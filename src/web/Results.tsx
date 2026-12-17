import { htmlReport } from "./export";
import { FileText } from "lucide-react";
import { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  CircleCheck,
  CircleDashed,
  CircleHelp,
  CircleMinus,
  CirclePlus,
  Download,
  Grid3X3,
  List,
  Printer,
  TriangleAlert,
} from "lucide-react";
import { labels, type Doc, type Report, type Row, type Status } from "./core";

export const icons = {
  matched: CircleCheck,
  missing: CircleMinus,
  changed: TriangleAlert,
  added: CirclePlus,
  review: CircleHelp,
};
function download(report: Report, docs: Doc[]) {
  const blob = new Blob(
    [
      JSON.stringify(
        { documents: docs.map((d) => d.name || "Text"), ...report },
        null,
        2,
      ),
    ],
    { type: "application/json" },
  );
  const a = document.createElement("a");
  const url = URL.createObjectURL(blob);
  a.href = url;
  a.download = "antar-comparison.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function Clause({ r, data }: { r: Row; data: Report }) {
  const Icon = icons[r.status];
  const nearest = r.nearest;
  const opposite = r.a === null ? data.left : data.right;
  return (
    <details className={"clause " + r.status}>
      <summary>
        {[r.a, r.b].map((id, i) => (
          <div className="sentence" key={i}>
            {id === null ? (
              <span className="ghost">
                <CircleDashed size={16} />
                No aligned passage
              </span>
            ) : (
              <>
                <small>
                  {i ? "B" : "A"}
                  {i && r.targets?.length === 2
                    ? id + 1 + "–" + (id + 2)
                    : id + 1}
                </small>
                <span dir="auto">
                  {i && r.targets
                    ? r.targets.map((k) => data.right[k]).join(" ")
                    : (i ? data.right : data.left)[id]}
                </span>
              </>
            )}
          </div>
        ))}
        <div className="state">
          <span>
            <Icon />
            {labels[r.status]}
          </span>
          <ChevronDown size={16} />
        </div>
        {!!r.changes.length && (
          <div className="changes">
            {r.changes.map((c) => (
              <span key={c.kind}>
                {c.kind}
                <b>{c.left || "—"}</b>
                <ArrowRight size={14} />
                <b>{c.right || "—"}</b>
              </span>
            ))}
          </div>
        )}
      </summary>
      <div className="evidence">
        {nearest !== undefined ? (
          <>
            <b>
              Closest candidate · {r.a === null ? "A" : "B"}
              {nearest + 1} · cosine {r.nearestScore?.toFixed(3)}
            </b>
            <p dir="auto">{opposite[nearest]}</p>No strong, unique pairing was
            available. Check for split or combined clauses.
          </>
        ) : (
          <>
            {r.targets?.length === 2 && (
              <div>Two adjacent clauses matched together</div>
            )}
            <b>Cosine similarity · {r.score?.toFixed(3)}</b>
            <p>
              {r.ambiguous
                ? "This pairing scored below 0.80 or has a competing match. Check both passages."
                : "These passages have a strong, distinct match. Similarity does not guarantee identical meaning."}{" "}
              {!!r.changes.length &&
                " Compare the highlighted values with the source wording."}
            </p>
          </>
        )}
      </div>
    </details>
  );
}
function Matrix({ data }: { data: Report }) {
  const [[a, b], setCell] = useState([0, 0]);
  const pairs = new Map(data.rows.map((r) => [r.a, r.targets || [r.b]]));
  return (
    <div className="heat">
      <h3>Passage similarity</h3>
      <p>
        Choose a cell to inspect a pair. Deeper purple means higher cosine
        similarity. Outlines show the selected alignments.
      </p>
      <div className="gridWrap">
        <table>
          <thead>
            <tr>
              <th />
              {data.right.map((_, i) => (
                <th key={i}>B{i + 1}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.scores.map((row, i) => (
              <tr key={i}>
                <th>A{i + 1}</th>
                {row.map((v, j) => (
                  <td key={j}>
                    <button
                      className={pairs.get(i)?.includes(j) ? "chosen" : ""}
                      aria-label={`A${i + 1}, B${j + 1}, cosine ${v}`}
                      style={{
                        backgroundColor: `rgba(79,65,222,${Math.max(0.04, (v - 0.45) * 1.75)})`,
                        color: v > 0.8 ? "white" : "#29265b",
                      }}
                      onClick={() => setCell([i, j])}
                    >
                      {v.toFixed(2)}
                    </button>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="evidence">
        <b>
          A{a + 1} ↔ B{b + 1} · cosine {data.scores[a][b].toFixed(3)}
        </b>
        <p dir="auto">{data.left[a]}</p>
        <p dir="auto">{data.right[b]}</p>
      </div>
    </div>
  );
}

export default function Results({
  result: d,
  docs,
  back,
  matrix = false,
}: {
  matrix?: boolean;
  result: Report;
  docs: Doc[];
  back: () => void;
}) {
  const [filter, select] = useState<Status | "all">("all");
  const [heat, toggle] = useState(false);
  const statuses: Status[] = [
    "matched",
    "missing",
    "changed",
    "added",
    "review",
  ];
  const shown = d.rows.filter((r) => filter === "all" || r.status === filter);
  return (
    <main className="report">
      <div className="tools">
        <button onClick={back}>
          <ArrowLeft />
          {matrix ? "Language matrix" : "Edit documents"}
        </button>
        <div />
        <button onClick={() => htmlReport(docs, [d])}>
          <FileText />
          HTML
        </button>
        <button onClick={() => download(d, docs)}>
          <Download />
          JSON
        </button>
        <button
          className="sample"
          onClick={() => {
            if (heat) {
              toggle(false);
              select("all");
              requestAnimationFrame(() =>
                requestAnimationFrame(() => window.print()),
              );
            } else window.print();
          }}
        >
          <Printer />
          Print / PDF
        </button>
      </div>
      <h1>Comparison report</h1>
      {d.recorded && (
        <p className="offline">
          Sample replay · This report uses recorded Param 2 similarities for the
          original sample.
        </p>
      )}
      <div className="stats">
        <button
          aria-pressed={filter === "all"}
          onClick={() => {
            select("all");
            toggle(false);
          }}
        >
          <div
            className="ring"
            style={{
              background: `conic-gradient(var(--accent) ${d.coverage}%, #e6e7fb 0)`,
            }}
          />
          <span>
            <b>{d.coverage}%</b>Coverage
          </span>
        </button>
        {statuses.map((key) => {
          const Icon = icons[key];
          return (
            <button
              key={key}
              className={key}
              aria-pressed={filter === key}
              onClick={() => {
                select(filter === key ? "all" : key);
                toggle(false);
              }}
            >
              <span>
                <b>{d.counts[key]}</b>
                <span>
                  <Icon />
                  {labels[key]}
                </span>
              </span>
            </button>
          );
        })}
      </div>
      <p className="note">
        {d.left.length - d.counts.missing} of {d.left.length} reference clauses
        paired, including changes and review flags. Check the wording before
        relying on a match.
      </p>
      <div className="switch">
        <button aria-pressed={!heat} onClick={() => toggle(false)}>
          <List />
          Clauses
        </button>
        <button aria-pressed={heat} onClick={() => toggle(true)}>
          <Grid3X3 />
          Similarity matrix
        </button>
      </div>
      {heat ? (
        <Matrix data={d} />
      ) : (
        <div className="list">
          <div className="columns">
            <b>A · {docs[0].language || docs[0].name || "Reference"}</b>
            <b>B · {docs[1].language || docs[1].name || "Comparison"}</b>
            <b>Status</b>
          </div>
          <div className="printFilter">
            {filter === "all" ? "All clauses" : labels[filter] + " only"}
          </div>
          {shown.map((r) => (
            <Clause key={r.a === null ? "b" + r.b : "a" + r.a} r={r} data={d} />
          ))}
          {!shown.length && (
            <div className="noRows">
              No clauses in this category.{" "}
              <button onClick={() => select("all")}>View all</button>
            </div>
          )}
        </div>
      )}
    </main>
  );
}
