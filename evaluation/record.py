"""Refresh the optional demo matrices using only the built-in fictional notices."""

import asyncio
import json

from src.compare import similarities
from src.documents import segment
from src.embeddings import ROOT, Param
from src.main import sample_digest, samples


async def run():
    model = Param()
    records = {}
    for item in samples:
        left = item["left"]
        for right in [item["right"]] + [v["text"] for v in item.get("versions", [])]:
            digest = sample_digest(left, right)
            if digest in records:
                continue
            matrix, pairs = await similarities(segment(left), segment(right), model)
            records[digest] = {
                "digest": digest,
                "source": left,
                "target": right,
                "scores": matrix.round(6).tolist(),
                "pairs": pairs.round(6).tolist(),
            }
    (ROOT / "src/recorded.json").write_text(
        json.dumps(list(records.values()), indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )


if __name__ == "__main__":
    asyncio.run(run())
