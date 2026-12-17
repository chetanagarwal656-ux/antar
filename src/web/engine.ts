import type { Report, Row, Status } from "./core";
import { differences } from "./values";

export function segment(value: string) {
  if (value.length > 40000)
    throw Error("Use up to 40,000 characters per document.");
  const parts = value
    .normalize()
    .split(/\r\n|[\n\r\u2028\u2029]/)
    .flatMap((s) =>
      s
        .replace(/^\s*(?:[-•●▪*–]\s+|\(?\p{Nd}{1,3}[.)]\s+)/u, "")
        .split(
          /(?<=[।॥!?。])\s*|(?<!\b(?:mr|ms|dr|rs|mrs|no)\.)(?<!रु\.)(?<=\.)\s+/iu,
        ),
    )
    .map((x) => x.trim())
    .filter((x) => /[\p{L}\p{N}]/u.test(x));
  if (!parts.length) throw Error("Add readable text to both documents.");
  if (parts.length > 160) throw Error("Compare up to 160 clauses at a time.");
  if (parts.some((t) => new TextEncoder().encode(t).length > 1900))
    throw Error("A passage is too long. Split it into shorter lines.");
  return parts;
}

// Rectangular Hungarian assignment, with one dummy per row for missing clauses.
// u and v are the current row and column potentials for the minimum-cost problem.
function align(scores: number[][]) {
  const n = scores.length,
    m = scores[0].length + n;
  const u = new Float64Array(n + 1),
    v = new Float64Array(m + 1);
  const owner = new Int32Array(m + 1),
    prev = new Int32Array(m + 1);
  for (let i = 1; i <= n; i++) {
    owner[0] = i;
    let col = 0;
    const best = new Float64Array(m + 1).fill(Infinity),
      used = new Uint8Array(m + 1);
    do {
      used[col] = 1;
      const row = owner[col];
      let delta = Infinity,
        next = 0;
      for (let j = 1; j <= m; j++)
        if (!used[j]) {
          const excess = Math.max((scores[row - 1][j - 1] ?? 0) - 0.72, 0);
          const reduced = -excess * excess - u[row] - v[j];
          if (reduced < best[j]) {
            best[j] = reduced;
            prev[j] = col;
          }
          if (best[j] < delta) {
            delta = best[j];
            next = j;
          }
        }
      for (let j = 0; j <= m; j++) {
        if (used[j]) {
          u[owner[j]] += delta;
          v[j] -= delta;
        } else best[j] -= delta;
      }
      col = next;
    } while (owner[col]);
    do {
      const j = prev[col];
      owner[col] = owner[j];
      col = j;
    } while (col);
  }
  const matches = new Map<number, number>();
  for (let j = 1; j <= m - n; j++)
    if (owner[j] && scores[owner[j] - 1][j - 1] >= 0.72)
      matches.set(owner[j] - 1, j - 1);
  return matches;
}
function joinSplits(
  scores: number[][],
  pairs: number[][],
  matches: Map<number, number>,
) {
  const owners = new Map([...matches].map(([a, b]) => [b, a]));
  const candidates: { i: number; j: number; gain: number }[] = [];
  pairs.forEach((row, i) =>
    row.forEach((v, j) => {
      const ids = [j, j + 1];
      if (matches.has(i) && !ids.includes(matches.get(i)!)) return;
      if (ids.some((k) => owners.has(k) && owners.get(k) !== i)) return;
      const [a, b] = ids.map((k) => scores[i][k]),
        gain = v - Math.max(a, b);
      if (v >= 0.8 && gain >= 0.015 && Math.min(a, b) >= 0.52)
        candidates.push({ i, j, gain });
    }),
  );
  const joined = new Set<number>(),
    used = new Set<number>();
  for (const { i, j } of candidates.sort((a, b) => b.gain - a.gain)) {
    if (joined.has(i) || used.has(j) || used.has(j + 1)) continue;
    joined.add(i);
    used.add(j);
    used.add(j + 1);
    matches.set(i, j);
  }
  return joined;
}
export function report(
  left: string[],
  right: string[],
  scores: number[][],
  pairs: number[][],
): Report {
  const matches = align(scores),
    joined = joinSplits(scores, pairs, matches);
  const rows: Row[] = [],
    used = new Set<number>();
  const round = (x: number) => Math.round(x * 10000) / 10000;
  function gap(a: number | null, b: number | null, values: number[]) {
    const best = Math.max(...values);
    rows.push({
      a,
      b,
      nearest: values.indexOf(best),
      nearestScore: round(best),
      status: a === null ? "added" : "missing",
      score: null,
      changes: [],
    });
  }
  left.forEach((value, i) => {
    const j = matches.get(i);
    if (j === undefined) return gap(i, null, scores[i]);
    const split = joined.has(i),
      targets = split ? [j, j + 1] : [j];
    targets.forEach((k) => used.add(k));
    const matrix = split ? pairs : scores,
      score = matrix[i][j];
    const next = Math.max(
      -1,
      ...scores[i].filter((_, k) => !targets.includes(k)),
      ...matrix.map((r, k) => (k === i ? -1 : r[j])),
    );
    const ambiguous = score < 0.8 || score - next < 0.045;
    const changes = differences(value, targets.map((k) => right[k]).join(" "));
    const status = changes.length
      ? "changed"
      : ambiguous && value !== right[j]
        ? "review"
        : "matched";
    rows.push({
      a: i,
      b: j,
      targets,
      status,
      changes,
      ambiguous,
      score: round(score),
    });
  });
  right.forEach((_, j) => {
    if (!used.has(j))
      gap(
        null,
        j,
        scores.map((row) => row[j]),
      );
  });
  const counts: Record<Status, number> = {
    matched: 0,
    review: 0,
    added: 0,
    missing: 0,
    changed: 0,
  };
  rows.forEach((r) => counts[r.status]++);
  return {
    left,
    right,
    counts,
    rows,
    scores: scores.map((row) => row.map(round)),
    coverage: Math.round((1000 * matches.size) / left.length) / 10,
  };
}
