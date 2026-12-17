import asyncio
import hashlib
import json

import numpy as np
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from .compare import compare, report
from .documents import MAX_BYTES, MAX_CHARS, extract, segment
from .embeddings import ROOT, Param, ProviderError, api_key

app = FastAPI(title="Antar", docs_url=None, redoc_url=None)
provider = Param()
samples = json.loads((ROOT / "src/samples.json").read_text(encoding="utf-8-sig"))


class Pair(BaseModel):
    left: str = Field(max_length=MAX_CHARS)
    right: str = Field(max_length=MAX_CHARS)


@app.middleware("http")
async def limit(request: Request, call_next):
    if request.method == "POST":
        cap = MAX_BYTES if request.url.path == "/api/extract" else 500_000
        size = request.headers.get("content-length", "")
        if not size.isdigit() or len(size) > 10 or int(size) > cap:
            return JSONResponse(
                {"detail": "Upload a file under 5 MB or shorten the input."},
                status_code=413,
            )
        if request.headers.get("sec-fetch-site") == "cross-site":
            return JSONResponse(
                {"detail": "Open Antar directly to analyze documents."}, status_code=403
            )
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Cache-Control"] = "no-store"
    response.headers["Content-Security-Policy"] = (
        "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'"
    )
    return response


@app.get("/api/config")
def config():
    return {"samples": samples, "configured": bool(api_key())}


@app.post("/api/extract")
async def upload(request: Request):
    try:
        # PyMuPDF must not be used concurrently from multiple threads.
        return {"text": extract(await request.body())}
    except ValueError as e:
        raise HTTPException(422, str(e)) from None


@app.post("/api/compare")
async def analyze(pair: Pair):
    try:
        async with asyncio.timeout(150):
            return await compare(pair.left, pair.right, provider)
    except ValueError as e:
        raise HTTPException(422, str(e)) from None
    except ProviderError as e:
        raise HTTPException(503, str(e)) from None
    except TimeoutError:
        raise HTTPException(
            504, "Analysis timed out. Try a shorter passage or retry."
        ) from None


def sample_digest(left, right):
    return hashlib.sha256(json.dumps([left, right]).encode()).hexdigest()


@app.post("/api/recorded")
async def recorded(pair: Pair):
    """Only exact sample inputs can use the measured public demonstration matrices."""
    digest = sample_digest(pair.left, pair.right)
    for record in json.loads((ROOT / "src/recorded.json").read_text()):
        if record["digest"] == digest:
            result = report(
                segment(pair.left),
                segment(pair.right),
                np.array(record["scores"]),
                np.array(record["pairs"]),
            )
            return {**result, "recorded": True}
    raise HTTPException(422, "Recorded scores only exist for unchanged samples.")


if (ROOT / "dist").is_dir():
    app.mount("/", StaticFiles(directory=ROOT / "dist", html=True), name="web")
