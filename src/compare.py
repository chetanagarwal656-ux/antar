"""Align both sides together, allowing any number of unmatched clauses."""

import itertools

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


def join_splits(scores, pairs, matches):
    """Attach an unmatched neighbor only if both halves support a stronger match."""
    owners = {j: i for i, j in matches.items()}
    candidates = []
    if pairs is not None:
        for j in range(pairs.shape[1]):
            owners_here = {owners[k] for k in (j, j + 1) if k in owners}
            if len(owners_here) > 1:
                continue
            for i in owners_here or set(range(len(scores))) - matches.keys():
                a, b = scores[i, j : j + 2]
                value = float(pairs[i, j])
                gain = value - max(a, b)
                if value >= 0.80 and gain >= 0.015 and min(a, b) >= 0.52:
                    candidates.append((-gain, i, j, value))
    taken = set()
    spans = {}
    for _, i, j, value in sorted(candidates):
        if i in spans or taken.intersection((j, j + 1)):
            continue
        spans[i] = (j, value)
        taken.update((j, j + 1))
        matches[i] = j
    return spans


def report(left, right, matrix, pairs=None):
    scores = np.clip(matrix, -1, 1)
    matches = align(scores)
    spans = join_splits(scores, pairs, matches)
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
        ids = [j, j + 1] if i in spans else [j]
        value = spans[i][1] if i in spans else float(scores[i, j])
        alternatives = np.concatenate(
            (
                np.delete(scores[i], ids),
                np.delete(pairs[:, j] if i in spans else scores[:, j], i),
            )
        )
        ambiguous = (
            value < STRONG_SCORE
            or value - float(alternatives.max(initial=-1)) < MIN_MARGIN
        )
        changes = differences(text, " ".join(right[k] for k in ids))
        status = (
            "changed"
            if changes
            else ("review" if ambiguous and text != right[j] else "matched")
        )
        rows.append(
            {
                "a": i,
                "b": j,
                "targets": ids,
                "status": status,
                "changes": changes,
                "score": round(value, 4),
                "ambiguous": ambiguous,
            }
        )
    used = set(matches.values()) | {j + 1 for j, _ in spans.values()}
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


async def similarities(left, right, model):
    adjacent = [x + " " + y for x, y in itertools.pairwise(right)]
    # Long combined passages can exceed the endpoint limit. Exclude such spans.
    eligible = [i for i, t in enumerate(adjacent) if len(t.encode()) <= 1900]
    values = await model.encode(left + right + [adjacent[i] for i in eligible])
    a = len(left)
    b = a + len(right)
    pairs = np.zeros((a, len(adjacent)))
    pairs[:, eligible] = values[:a] @ values[b:].T
    return values[:a] @ values[a:b].T, pairs


async def compare(a, b, model):
    left, right = segment(a), segment(b)
    return report(left, right, *await similarities(left, right, model))
