"""Refresh the optional demo matrices using only the built-in fictional notices."""

import asyncio
import json

from src.documents import segment
from src.embeddings import ROOT, Param
from src.main import sample_digest, samples


async def run():
    model = Param()
    records = []
    for item in samples:
        left, right = item["left"], item["right"]
        a, b = segment(left), segment(right)
        vectors = await model.encode(a + b)
        matrix = vectors[: len(a)] @ vectors[len(a) :].T
        records.append(
            {"digest": sample_digest(left, right), "scores": matrix.round(6).tolist()}
        )
    (ROOT / "src/recorded.json").write_text(
        json.dumps(records, indent=2) + "\n", encoding="utf-8"
    )


if __name__ == "__main__":
    asyncio.run(run())
