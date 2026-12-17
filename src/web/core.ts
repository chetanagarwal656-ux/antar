export type Sample = {
  versions?: { language: string; text: string }[];
  title: string;
  from: string;
  to: string;
  left: string;
  right: string;
};
export type Doc = {
  language?: string;
  text: string;
  name: string;
  paste: boolean;
};
export const empty = (): Doc => ({ text: "", name: "", paste: false });
export const labels = {
  matched: "Matched",
  changed: "Changed",
  missing: "Missing",
  added: "Added",
  review: "Review",
};
export type Status = keyof typeof labels;
export type Row = {
  targets?: number[];
  a: number | null;
  b: number | null;
  status: Status;
  score: number | null;
  ambiguous?: boolean;
  nearest?: number;
  nearestScore?: number;
  changes: { kind: string; left: string; right: string }[];
};
export type Report = {
  recorded?: boolean;
  left: string[];
  right: string[];
  counts: Record<Status, number>;
  rows: Row[];
  coverage: number;
  scores: number[][];
};
export async function api<T>(
  path: string,
  body?: BodyInit,
  signal?: AbortSignal,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch("/api/" + path, {
      method: body ? "POST" : "GET",
      body,
      headers:
        typeof body === "string" ? { "Content-Type": "application/json" } : {},
      signal,
    });
  } catch {
    throw Error(
      "Unable to reach Antar. Check that the server is running, then try again.",
    );
  }
  const result = await response.json().catch(() => null);
  if (!response.ok || !result)
    throw Error(
      typeof result?.detail === "string"
        ? result.detail
        : "Could not process this request. Check the documents and retry.",
    );
  return result;
}
