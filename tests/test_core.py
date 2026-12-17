import asyncio

import httpx
import numpy as np
import pymupdf
import pytest
from fastapi.testclient import TestClient

from src.compare import align, report
from src.documents import MAX_BYTES, extract, segment
from src.embeddings import Param, ProviderError, request, vectors
from src.facts import differences
from src.main import app, samples


@pytest.mark.parametrize(
    "a,b",
    [
        ("₹3,00,000", "३ लाख रुपये"),
        ("1.5 crore", "1,50,00,000"),
        ("99.5%", "९९.५ प्रतिशत"),
        ("01/12/2026", "1 दिसंबर २०२६"),
        ("2026-12-31", "31 डिसेंबर 2026"),
        ("December 31, 2026", "३१ डिसेंबर २०२६"),
        ("6 pm", "शाम ६ बजे"),
        ("12 am", "00:00"),
        ("21:30", "9:30 PM"),
        ("3 lakh", "₹३०००००"),
    ],
)
def test_values_equal(a, b):
    assert not differences(a, b)


@pytest.mark.parametrize(
    "a,b,kind",
    [
        ("3 lakh", "4 लाख", "Number"),
        ("9 PM", "शाम ६ बजे", "Time"),
        ("December 31, 2026", "20 दिसंबर 2026", "Date"),
        ("31/12/26", "30.12.26", "Date"),
        ("12%", "१४ टक्के", "Percentage"),
        ("₹2,000", "Free", "Number"),
        ("Festival", "3 tickets", "Number"),
    ],
)
def test_value_change(a, b, kind):
    assert differences(a, b)[0]["kind"] == kind


def test_segment():
    assert segment("1. Pay Rs. 5.50 now. Pay here!\n• अंतिम दिन।आवेदन करें।") == [
        "Pay Rs. 5.50 now.",
        "Pay here!",
        "अंतिम दिन।",
        "आवेदन करें।",
    ]
    assert len(segment(samples[0]["left"])) == 8
    assert len(segment(samples[0]["right"])) == 6


@pytest.mark.parametrize("s", ["", "...", "a" * 2000, "x\n" * 161, "a" * 40001])
def test_rejected_text(s):
    with pytest.raises(ValueError):
        segment(s)


def test_assignment():
    assert align(np.array([[0.75, 0.1], [0.99, 0.2], [0.5, 0.97]])) == {1: 0, 2: 1}
    assert not align(np.full((2, 2), 0.45))
    assert align(np.array([[0.75, 0.92], [0.89, 0.5]])) == {0: 1, 1: 0}


def test_categories():
    r = report(
        ["Pay 5", "ab", "z"],
        ["bb", "Pay 7", "x"],
        np.array([[0.55, 0.94, 0.2], [0.75, 0.1, 0.23], [0.65, 0.2, 0.3]]),
    )
    assert r["counts"] == {
        "missing": 1,
        "added": 1,
        "review": 1,
        "matched": 0,
        "changed": 1,
    }
    assert r["coverage"] == 66.7
    assert r["rows"][0]["changes"][0]["right"] == "7"


def test_similar_second_best():
    r = report(["first"], ["second", "third"], np.array([[0.92, 0.91]]))
    assert r["rows"][0]["status"] == "review"


def test_readable_pdf():
    with pymupdf.open() as pdf:
        page = pdf.new_page()
        page.insert_text((60, 60), "Applications must be\nsubmitted by Friday.")
        assert extract(pdf.tobytes()) == "Applications must be submitted by Friday."
        locked = pdf.tobytes(
            encryption=pymupdf.PDF_ENCRYPT_AES_256, owner_pw="test", user_pw="test"
        )
        with pytest.raises(ValueError, match="Unlock"):
            extract(locked)


def test_pdf_scan():
    with pymupdf.open() as pdf:
        page = pdf.new_page()
        page.insert_image(
            page.rect, pixmap=pymupdf.Pixmap(pymupdf.csRGB, (0, 0, 64, 64), 0)
        )
        with pytest.raises(ValueError, match="selectable"):
            extract(pdf.tobytes())


def test_server():
    with TestClient(app, raise_server_exceptions=False) as client:
        assert set(client.get("/api/config").json()) == {"samples", "configured"}
        for contents in (b"", b"abc\x00", b"%PDF-damaged", b"\xff\x00", b" " * 300):
            assert client.post("/api/extract", content=contents).status_code == 422
        assert (
            client.post("/api/extract", content=b"x" * (MAX_BYTES + 1)).status_code
            == 413
        )
        assert (
            client.post("/api/extract", content="भारत".encode()).json()["text"]
            == "भारत"
        )
        assert (
            client.post("/api/compare", json={"left": " ", "right": "abc"}).status_code
            == 422
        )
        assert (
            client.post(
                "/api/compare", json={}, headers={"Sec-Fetch-Site": "cross-site"}
            ).status_code
            == 403
        )
        assert client.get("/.env").status_code == 404


def test_output_validation():
    for response in (
        {},
        {"data": []},
        {"data": [{"index": 0, "embedding": [0] * 2048}]},
        {"data": [{"index": 0, "embedding": [1]}]},
    ):
        with pytest.raises(ProviderError):
            vectors(response, 1)
    m = vectors(
        {
            "data": [
                {"index": 1, "embedding": [2] * 2048},
                {"index": 0, "embedding": [-1] * 2048},
            ]
        },
        2,
    )
    assert m[0, 0] < 0 and np.allclose(np.linalg.norm(m, axis=1), 1)


def test_provider_rejection():
    async def run():
        async with httpx.AsyncClient(
            transport=httpx.MockTransport(lambda r: httpx.Response(401))
        ) as client:
            with pytest.raises(ProviderError, match="rejected"):
                await request(client, ["test"])

    asyncio.run(run())


def test_cache(monkeypatch):
    calls = []

    async def mock(client, texts):
        calls.append(texts)
        return np.eye(len(texts))

    monkeypatch.setattr("src.embeddings.request", mock)
    monkeypatch.setattr("src.embeddings.api_key", lambda: "test")

    async def run():
        m = Param()
        a = await m.encode(["a", "b", "a"])
        b = await m.encode(["b", "a"])
        assert np.array_equal(a[[1, 2]], b)
        assert calls == [["a", "b"]]

    asyncio.run(run())


def test_recordings():
    with TestClient(app) as client:
        for data in samples:
            response = client.post("/api/recorded", json=data)
            assert response.status_code == 200
            assert response.json()["recorded"]
            assert (
                client.post("/api/recorded", json={**data, "left": "new"}).status_code
                == 422
            )


def test_date_and_time_context():
    assert not differences("Class 1", "कक्षा 1 में")
    assert not differences("रात्री ९ वाजता", "9 PM")
    assert not differences("2 May 2026", "२ मे २०२६")
    assert not differences("15 per cent", "१५ टक्के")
    assert differences("9" * 38, "9" * 37 + "8")


def test_missing_key(monkeypatch):
    monkeypatch.setattr("src.embeddings.api_key", lambda: "")
    with pytest.raises(ProviderError):
        asyncio.run(Param().encode(["test"]))


def test_retry_and_split(monkeypatch):
    seen = []

    def serve(req):
        import json

        inputs = json.loads(req.content)["input"]
        seen.append(inputs)
        if len(seen) == 1:
            return httpx.Response(429)
        if len(inputs) > 1:
            return httpx.Response(413)
        return httpx.Response(
            200, json={"data": [{"index": 0, "embedding": [1.0] * 2048}]}
        )

    async def pause(_):
        pass

    monkeypatch.setattr("asyncio.sleep", pause)

    async def run():
        async with httpx.AsyncClient(transport=httpx.MockTransport(serve)) as c:
            out = await request(c, ["a", "b"])
            assert out.shape == (2, 2048)

    asyncio.run(run())
    assert seen == [["a", "b"], ["a", "b"], ["a"], ["b"]]


def test_split_preserves_changes():
    d = report(
        ["Submit two forms within 15 days."],
        ["Submit two forms.", "Within 30 days."],
        np.array([[0.69, 0.62]]),
        np.array([[0.92]]),
    )
    assert d["coverage"] == 100
    assert d["rows"][0]["targets"] == [0, 1]
    assert d["rows"][0]["status"] == "changed"
    assert d["counts"]["added"] == 0


def test_split_never_steals_neighbor():
    d = report(
        ["alpha", "beta"],
        ["first", "second"],
        np.array([[0.88, 0.62], [0.59, 0.85]]),
        np.array([[0.99], [0.7]]),
    )
    assert [r["targets"] for r in d["rows"]] == [[0], [1]]


def test_split_not_improved():
    d = report(
        ["alpha"], ["first", "extra"], np.array([[0.90, 0.68]]), np.array([[0.91]])
    )
    assert d["counts"]["added"] == 1


def test_four_language_replay():
    s = samples[-1]
    with TestClient(app) as client:
        a, b = [
            client.post(
                "/api/recorded", json={"left": s["left"], "right": v["text"]}
            ).json()
            for v in s["versions"]
        ]
    assert a["coverage"] == 100
    assert a["rows"][6]["targets"] == [6, 7]
    assert a["counts"]["added"] == 0
    assert b["coverage"] == 87.5
    assert b["counts"]["changed"] == 1
    assert b["counts"]["added"] == 1
    assert b["counts"]["missing"] == 1


def test_gujarati():
    assert not differences("31 December 2026", "૩૧ ડિસેમ્બર ૨૦૨૬")
    assert not differences("₹300000", "૩ લાખ")
