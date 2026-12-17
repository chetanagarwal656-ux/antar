"""Align both sides together, allowing any number of unmatched clauses."""

import numpy as np
from scipy.optimize import linear_sum_assignment

from .documents import segment
from .facts import differences

MIN_SCORE = 0.72
STRONG_SCORE = 0.80
MIN_MARGIN = 0.045


def align(scores, threshold=MIN_SCORE):
    # A private dummy column per source clause lets either document have gaps.
    # A zero-utility unmatched choice beats any below-threshold pairing.
    utility = np.maximum(scores - threshold, 0) ** 2
    left, right = linear_sum_assignment(
        np.hstack((utility, np.zeros((len(scores), len(scores))))), maximize=True
    )
    return {
        int(i): int(j)
        for i, j in zip(left, right)
        if j < scores.shape[1] and scores[i, j] >= threshold
    }


def report(left, right, matrix):
    scores = np.clip(matrix, -1, 1)
    matches = align(scores)
    rows = []
    for i, text in enumerate(left):
        j = matches.get(i)
        if j is None:
            best = int(scores[i].argmax())
            rows.append(
                {
                    "a": i,
                    "b": None,
                    "status": "missing",
                    "changes": [],
                    "score": None,
                    "nearest": best,
                    "nearestScore": round(float(scores[i, best]), 4),
                }
            )
            continue
        value = float(scores[i, j])
        alternatives = np.concatenate(
            (np.delete(scores[i], j), np.delete(scores[:, j], i))
        )
        ambiguous = (
            value < STRONG_SCORE
            or value - float(alternatives.max(initial=-1)) < MIN_MARGIN
        )
        changes = differences(text, right[j])
        status = (
            "changed"
            if changes
            else ("review" if ambiguous and text != right[j] else "matched")
        )
        rows.append(
            {
                "a": i,
                "b": j,
                "status": status,
                "changes": changes,
                "score": round(value, 4),
                "ambiguous": ambiguous,
            }
        )
    used = set(matches.values())
    for j in range(len(right)):
        if j not in used:
            best = int(scores[:, j].argmax())
            rows.append(
                {
                    "a": None,
                    "b": j,
                    "status": "added",
                    "changes": [],
                    "score": None,
                    "nearest": best,
                    "nearestScore": round(float(scores[best, j]), 4),
                }
            )
    counts = {
        name: sum(r["status"] == name for r in rows)
        for name in ("matched", "missing", "added", "changed", "review")
    }
    return {
        "left": left,
        "right": right,
        "rows": rows,
        "counts": counts,
        "coverage": round(100 * len(matches) / len(left), 1),
        "scores": scores.round(4).tolist(),
    }


async def compare(a, b, model):
    left, right = segment(a), segment(b)
    values = await model.encode(left + right)
    return report(left, right, values[: len(left)] @ values[len(left) :].T)
