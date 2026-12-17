"""Reproducible evaluation on synthetic, manually aligned notices."""

import asyncio
import json
import random
import re
import unicodedata
from collections import Counter
from pathlib import Path

import numpy as np

from src.compare import align, compare
from src.embeddings import Param

HERE = Path(__file__).parent


def tokens(s):
    normal = "".join(
        str(unicodedata.decimal(c)) if c.isdecimal() else c for c in s.casefold()
    )
    return set(re.findall(r"\w+", normal))


def keyword(a, b):
    x, y = tokens(a), tokens(b)
    return len(x & y) / len(x | y)


async def run():
    model = Param()
    results = []
    measures = Counter()
    for topic, *rows in json.loads(
        (HERE / "cases.json").read_text(encoding="utf-8-sig")
    ):
        for n, language in enumerate(["Hindi", "Marathi"], start=1):
            ids = [i for i, row in enumerate(rows) if row[n]]
            random.Random(topic + language).shuffle(ids)
            a = [row[0] for row in rows if row[0]]
            b = [rows[i][n] for i in ids]
            expected = {i: ids.index(i) for i in range(len(a)) if i in ids}
            result = await compare("\n".join(a), "\n".join(b), model)
            assert result["left"] == [unicodedata.normalize("NFC", s) for s in a]
            assert result["right"] == [unicodedata.normalize("NFC", s) for s in b]
            baseline = align(
                np.array([[keyword(x, y) for y in b] for x in a]), threshold=0.10
            )
            actual = {
                r["a"]: r["b"]
                for r in result["rows"]
                if r["a"] is not None and r["b"] is not None
            }
            gold = {
                i: (
                    "missing"
                    if i not in expected
                    else "changed"
                    if len(rows[i]) == 4
                    else "matched"
                )
                for i in range(len(a))
            }
            measures["reference"] += len(a)
            measures["extra"] += len(b) - len(expected)
            for name, got in [("keyword", baseline), ("antar", actual)]:
                measures[name + "_aligned"] += sum(
                    got.get(i) == j for i, j in expected.items()
                )
                measures[name + "_correct_with_gaps"] += sum(
                    got.get(i) == expected.get(i) for i in range(len(a))
                )
            measures["pairs"] += len(expected)
            for status in ("missing", "added", "changed", "matched", "review"):
                truth = {(i, expected.get(i)) for i, s in gold.items() if s == status}
                if status == "added":
                    truth = {
                        (None, j) for j in range(len(b)) if j not in expected.values()
                    }
                found = {
                    (r["a"], r["b"]) for r in result["rows"] if r["status"] == status
                }
                measures[status + "_expected"] += len(truth)
                measures[status + "_predicted"] += len(found)
                measures[status + "_correct"] += len(truth & found)
            results.append(
                {
                    "topic": topic,
                    "language": language,
                    "expected": expected,
                    "gold": gold,
                    "keyword": baseline,
                    "output": result,
                }
            )
    print(dict(measures))
    (HERE / "results.json").write_text(
        json.dumps(
            {"metrics": measures, "cases": results}, ensure_ascii=False, indent=2
        )
        + "\n",
        encoding="utf-8",
    )


if __name__ == "__main__":
    asyncio.run(run())
