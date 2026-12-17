import { useState, useRef } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  Download,
  Printer,
  X,
  FileText,
} from "lucide-react";
import { labels, type Doc, type Row, type Report, type Status } from "./core";
import Results, { icons } from "./Results";
import { htmlReport, save, namesOf } from "./export";
type Cell = { row: Row; col: number };
export default function Parity({
  docs,
  reports,
  back,
}: {
  docs: Doc[];
  reports: Report[];
  back: () => void;
}) {
  const [pair, view] = useState<number>();
  const [filter, select] = useState<Status | "all" | "issues">("all");
  const [focus, pick] = useState<Cell>();
  const modal = useRef<HTMLDialogElement>(null);
  const names = namesOf(docs),
    rows = reports[0].left;
  const all = reports.flatMap((d) => d.rows);
  const issues = all.filter((r) => r.status !== "matched");
  const count = (k: Status) => all.filter((r) => r.status === k).length;
  const additions = reports.flatMap((d, j) =>
    d.rows.filter((r) => r.status === "added").map((row) => ({ row, col: j })),
  );
  const visible = (row: Row) =>
    filter === "all" ||
    (filter === "issues" ? row.status !== "matched" : row.status === filter);
  function open(j: number) {
    view(j);
    window.scrollTo(0, 0);
  }
  if (pair !== undefined)
    return (
      <Results
        result={reports[pair]}
        docs={[docs[0], docs[pair + 1]]}
        matrix
        back={() => view(undefined)}
      />
    );
  function cell(row: Row, col: number) {
    const Icon = icons[row.status];
    return (
      <button
        className={"cell " + row.status}
        onClick={() => {
          pick({ row, col });
          modal.current?.showModal();
        }}
        aria-label={
          names[col + 1] +
          " " +
          (row.a === null ? "B" + (row.b! + 1) : "A" + (row.a + 1)) +
          " " +
          labels[row.status]
        }
      >
        <Icon size={16} />
        {labels[row.status]}
        {row.targets?.length === 2 && <small>×2</small>}
      </button>
    );
  }
  const shown = rows
    .map((text, i) => ({ text, i }))
    .filter(({ i }) => reports.some((d) => visible(d.rows[i])));
  const extras = additions.filter(({ row }) => visible(row));
  const r = focus?.row,
    d = focus && reports[focus.col];
  return (
    <main className="report parity">
      <div className="tools">
        <button onClick={back}>
          <ArrowLeft />
          Edit documents
        </button>
        <div />
        <button
          onClick={() =>
            save(
              JSON.stringify({ documents: names, reports }, null, 2),
              "application/json",
              "antar-matrix.json",
            )
          }
        >
          <Download />
          JSON
        </button>
        <button onClick={() => htmlReport(docs, reports)}>
          <FileText />
          HTML
        </button>
        <button className="sample" onClick={() => window.print()}>
          <Printer />
          Print / PDF
        </button>
      </div>
      <h1>Language matrix</h1>
      <p>
        {rows.length} reference clauses · {reports.length} versions ·{" "}
        {issues.length} flags
        {reports[0].recorded
          ? " · Sample replay with recorded Param 2 scores"
          : ""}
      </p>
      <div className="languages">
        {reports.map((d, j) => (
          <button
            key={j}
            onClick={() => open(j)}
            aria-label={"Open " + names[j + 1] + " report"}
          >
            <span>
              <b>{names[j + 1]}</b>
              <ArrowUpRight size={17} />
            </span>
            <strong>
              {d.coverage}% <small>coverage</small>
            </strong>
            <span className="barline">
              {d.rows
                .filter((r) => r.a !== null)
                .map((r, i) => (
                  <i key={i} className={r.status} />
                ))}
            </span>
            <small>
              {d.counts.missing} missing · {d.counts.changed} changed ·{" "}
              {d.counts.added} added · {d.counts.review} review
            </small>
          </button>
        ))}
      </div>
      <div className="filters">
        {(
          [
            "all",
            "issues",
            "missing",
            "changed",
            "added",
            "review",
            "matched",
          ] as const
        ).map((k) => (
          <button key={k} aria-pressed={filter === k} onClick={() => select(k)}>
            {k === "all"
              ? "All clauses"
              : k === "issues"
                ? "Flags " + issues.length
                : labels[k] + " " + count(k)}
          </button>
        ))}
      </div>
      <div className="printFilter">
        {filter === "all" ? "All clauses" : "Filtered by " + filter}
      </div>
      <p className="swipe">Swipe the table to compare all languages →</p>
      <div className="parityTable">
        <table style={{ minWidth: 245 + reports.length * 148 }}>
          <thead>
            <tr>
              <th>{names[0]} · Reference</th>
              {names.slice(1).map((name, j) => (
                <th key={j}>{name}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map(({ text, i }) => (
              <tr key={i}>
                <td>
                  <small>A{i + 1}</small>
                  <span dir="auto">{text}</span>
                </td>
                {reports.map((data, j) => (
                  <td key={j}>{cell(data.rows[i], j)}</td>
                ))}
              </tr>
            ))}
            {extras.map(({ row, col }, idx) => (
              <tr key={"add" + idx}>
                <td>
                  <small>+</small>
                  <span dir="auto">{reports[col].right[row.b!]}</span>
                </td>
                {reports.map((_, j) => (
                  <td key={j}>{col === j ? cell(row, j) : "—"}</td>
                ))}
              </tr>
            ))}
            {!shown.length && !extras.length && (
              <tr>
                <td colSpan={docs.length}>No clauses in this category.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="note">
        Select a cell to inspect the wording or a language to open its full
        report. Coverage includes changed and review pairs. ×2 marks two clauses
        matched together.
      </p>
      <dialog
        ref={modal}
        aria-label="Clause evidence"
        onClick={(e) => {
          if (e.target === modal.current) modal.current?.close();
        }}
      >
        <div className="modal">
          <button
            aria-label="Close evidence"
            className="icon close"
            onClick={() => modal.current?.close()}
          >
            <X />
          </button>
          {focus && r && d && (
            <>
              <h2>
                {labels[r.status]}
                {r.a !== null ? " · A" + (r.a + 1) : ""}
              </h2>
              <h3>{names[0]}</h3>
              <p dir="auto">
                {r.a === null ? "No reference clause" : d.left[r.a]}
              </p>
              <h3>{names[focus.col + 1]}</h3>
              <p dir="auto">
                {r.b === null
                  ? "No aligned passage"
                  : (r.targets || [r.b]).map((k) => d.right[k]).join(" ")}
              </p>
              {r.changes.map((c) => (
                <p className="difference" key={c.kind}>
                  {c.kind} · {c.left || "—"} → {c.right || "—"}
                </p>
              ))}
              {r.score !== null ? (
                <p>
                  {r.targets?.length === 2
                    ? "Combined cosine"
                    : "Cosine similarity"}{" "}
                  · {r.score.toFixed(3)}
                  {r.ambiguous ? " · Verify pairing" : ""}
                </p>
              ) : (
                <>
                  <h3>Nearest candidate · {r.nearestScore?.toFixed(3)}</h3>
                  <p dir="auto">
                    {(r.a === null ? d.left : d.right)[r.nearest!]}
                  </p>
                </>
              )}
              <button className="choice" onClick={() => open(focus.col)}>
                Open full report <ArrowUpRight size={17} />
              </button>
            </>
          )}
        </div>
      </dialog>
    </main>
  );
}
