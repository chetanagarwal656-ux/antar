import samples from "../samples.json";
import recorded from "../recorded.json";
import { report, segment } from "./engine";
import type { Report } from "./core";

export const hosted = import.meta.env.MODE === "pages";
export { samples };
const endpoint = "https://api-3cf4b59f.bharatgen.com/v1/embeddings";
const cache = new Map<string, number[]>();
let key = "";
export function configure(value: string) {
  key = value.trim();
  cache.clear();
}
export function isSample(left: string, right: string) {
  return samples.some(
    (s) =>
      s.left === left &&
      (s.right === right || s.versions?.some((v) => v.text === right)),
  );
}
function saved(left: string, right: string) {
  for (const s of samples) {
    for (const other of [s.right, ...(s.versions ?? []).map((v) => v.text)]) {
      if (s.left === left && other === right) {
        const record = recorded.find(
          (r) => r.source === left && r.target === right,
        );
        if (record) return record;
      }
    }
  }
  throw Error("Choose an unchanged sample to use recorded scores.");
}
async function batch(
  input: string[],
  signal: AbortSignal,
): Promise<number[][]> {
  for (let i = 0; i < 3; i++) {
    signal.throwIfAborted();
    let res: Response;
    try {
      res = await fetch(endpoint, {
        method: "POST",
        headers: {
          Authorization: "Bearer " + key,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ model: "param2-embedding", input }),
        credentials: "omit",
        redirect: "error",
        referrerPolicy: "no-referrer",
        signal: AbortSignal.any([signal, AbortSignal.timeout(35000)]),
      });
    } catch {
      signal.throwIfAborted();
      if (i === 2)
        throw Error(
          "Cannot reach BharatGen. Check your network or try a recorded sample.",
        );
      await new Promise((resolve) => setTimeout(resolve, 1000 * 2 ** i));
      continue;
    }
    if (res.ok) {
      const data = (await res.json()).data as {
        index: number;
        embedding: number[];
      }[];
      if (!Array.isArray(data) || data.length !== input.length)
        throw Error("Incomplete response from Param 2.");
      return data
        .sort((a, b) => a.index - b.index)
        .map(({ index, embedding: v }, j) => {
          if (
            index !== j ||
            !Array.isArray(v) ||
            v.length !== 2048 ||
            !v.every(Number.isFinite)
          )
            throw Error("Invalid Param 2 response.");
          const norm = Math.hypot(...v);
          if (!norm || !Number.isFinite(norm))
            throw Error("Invalid vector from Param 2.");
          return v.map((n) => n / norm);
        });
    }
    if (res.status === 401 || res.status === 403)
      throw Error("The key was rejected. Check your event key and retry.");
    if ([400, 413, 422].includes(res.status) && input.length > 1) {
      const mid = Math.floor(input.length / 2);
      return [
        ...(await batch(input.slice(0, mid), signal)),
        ...(await batch(input.slice(mid), signal)),
      ];
    }
    if (res.status < 500 && res.status !== 429)
      throw Error("BharatGen rejected this input. Try a shorter passage.");
    await new Promise((resolve) => setTimeout(resolve, 1000 * 2 ** i));
  }
  throw Error(
    "BharatGen is busy or the rate limit was reached. Wait a minute and retry.",
  );
}
async function encode(texts: string[], signal: AbortSignal) {
  if (!key)
    throw Error("Connect your own BharatGen event key for custom text.");
  const ids = await Promise.all(
    texts.map(async (t) =>
      Array.from(
        new Uint8Array(
          await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)),
        ),
      ).join("."),
    ),
  );
  const missing = new Map<string, string>();
  ids.forEach((id, i) => {
    if (!cache.has(id)) missing.set(id, texts[i]);
  });
  const items = [...missing];
  const vectors = new Map(cache);
  for (let i = 0; i < items.length; i += 12) {
    const group = items.slice(i, i + 12);
    const data = await batch(
      group.map((x) => x[1]),
      signal,
    );
    signal.throwIfAborted();
    group.forEach(([id], j) => {
      vectors.set(id, data[j]);
      cache.set(id, data[j]);
    });
    while (cache.size > 1500) cache.delete(cache.keys().next().value!);
  }
  return ids.map((id) => vectors.get(id)!);
}
export async function webCompare(
  left: string,
  right: string,
  replay: boolean,
  signal: AbortSignal,
): Promise<Report> {
  const a = segment(left),
    b = segment(right);
  if (replay) {
    const { scores, pairs } = saved(left, right);
    return { ...report(a, b, scores, pairs), recorded: true };
  }
  const adjacent = b.slice(1).map((v, j) => b[j] + " " + v);
  const eligible = adjacent.map(
    (s) => new TextEncoder().encode(s).length <= 1900,
  );
  const vectors = await encode(
    [...a, ...b, ...adjacent.filter((_, i) => eligible[i])],
    signal,
  );
  const dot = (x: number[], y: number[]) =>
    Math.max(
      -1,
      Math.min(
        1,
        x.reduce((sum, n, i) => sum + n * y[i], 0),
      ),
    );
  const matrix = a.map((_, i) =>
    b.map((_, j) => dot(vectors[i], vectors[a.length + j])),
  );
  const pairs = a.map((_, i) => {
    let k = a.length + b.length;
    return adjacent.map((_, j) =>
      eligible[j] ? dot(vectors[i], vectors[k++]) : 0,
    );
  });
  return report(a, b, matrix, pairs);
}
export async function extractFile(file: File) {
  if (/\.txt$/i.test(file.name)) {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(
      await file.arrayBuffer(),
    );
    if (!text.trim() || text.includes("\0"))
      throw Error("Choose a readable UTF-8 TXT file.");
    return text.trim();
  }
  const { getDocument, GlobalWorkerOptions } = await import("pdfjs-dist");
  GlobalWorkerOptions.workerSrc = (
    await import("pdfjs-dist/build/pdf.worker.min.mjs?url")
  ).default;
  const task = getDocument({
    data: await file.arrayBuffer(),
    useSystemFonts: true,
  });
  try {
    const pdf = await task.promise;
    if (pdf.numPages > 50) throw Error("Use up to 50 pages.");
    const pages: string[] = [];
    for (let n = 1; n <= pdf.numPages; n++) {
      const content = await (await pdf.getPage(n)).getTextContent();
      const page = content.items
        .map((x) => ("str" in x ? x.str + (x.hasEOL ? "\n" : "") : ""))
        .join("")
        .trim();
      if (!page) throw Error("A page has no selectable text.");
      pages.push(
        page.replace(/(?<![.?!।])\n(?!\s*(?:\d{1,3}[.)]|[•●▪-])\s)/g, " "),
      );
      if (pages.join("\n").length > 40000)
        throw Error("Use up to 40,000 characters.");
    }
    return pages.join("\n");
  } catch (e) {
    if (e instanceof Error && /^(Use up to|A page)/.test(e.message)) throw e;
    throw Error("This PDF could not be opened. Unlock it or paste the text.");
  } finally {
    await task.destroy();
  }
}
