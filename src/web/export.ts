import { labels, type Report, type Doc } from "./core";
export function save(data: string, type: string, name: string) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const escapeText = (s: string) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
export const namesOf = (docs: Doc[]) =>
  docs.map(
    (d, i) => d.language || d.name || (i ? "Version " + i : "Reference"),
  );
export function htmlReport(docs: Doc[], reports: Report[]) {
  const names = namesOf(docs).map(escapeText);
  const head =
    "<tr><th>" +
    names[0] +
    "</th>" +
    names
      .slice(1)
      .map((l, j) => "<th>" + l + " · " + reports[j].coverage + "%</th>")
      .join("") +
    "</tr>";
  const cells = reports[0].left
    .map(
      (s, i) =>
        "<tr><td>" +
        escapeText(s) +
        "</td>" +
        reports
          .map(
            (d) =>
              '<td class="' +
              d.rows[i].status +
              '">' +
              labels[d.rows[i].status] +
              "</td>",
          )
          .join("") +
        "</tr>",
    )
    .join("");
  const sections = reports
    .map(
      (d, j) =>
        "<h2>" +
        names[j + 1] +
        " · " +
        d.coverage +
        "% coverage</h2><table><tr><th>" +
        names[0] +
        "</th><th>" +
        names[j + 1] +
        "</th><th>Status</th></tr>" +
        d.rows
          .map((r) => {
            const detail = r.changes
              .map((c) =>
                escapeText(
                  c.kind + " " + (c.left || "—") + " → " + (c.right || "—"),
                ),
              )
              .join("<br>");
            return (
              '<tr><td dir="auto">' +
              (r.a === null ? "—" : escapeText(d.left[r.a])) +
              '</td><td dir="auto">' +
              (r.b === null
                ? "—"
                : escapeText(
                    (r.targets || [r.b]).map((k) => d.right[k]).join(" "),
                  )) +
              '</td><td class="' +
              r.status +
              '">' +
              labels[r.status] +
              (r.score === null ? "" : " · " + r.score.toFixed(3)) +
              "<br>" +
              detail +
              "</td></tr>"
            );
          })
          .join("") +
        "</table>",
    )
    .join("");
  save(
    '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Antar comparison report</title><style>body{font:16px/1.5 system-ui;color:#1a213c;margin:4%}h1{color:#4b43d5}table{border-collapse:collapse;width:100%}td,th{padding:10px;border:1px solid #dce0ee;overflow-wrap:anywhere}th{text-align:left;background:#f1f2ff}tr{break-inside:avoid}.changed{color:#995600}.missing{color:#aa0030}.matched{color:#00784e}.added{color:#225fb9}</style><h1>Antar · Comparison report</h1><p>' +
      (reports[0].recorded
        ? "Sample replay · Recorded Param 2 scores"
        : "Param 2 Embedding") +
      " · Coverage includes changed and review pairs. Check the original wording. Scores are cosine similarities.</p><table>" +
      head +
      cells +
      "</table>" +
      sections +
      "</html>",
    "text/html",
    "antar-report.html",
  );
}
