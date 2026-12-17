import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowLeftRight,
  ArrowRight,
  ArrowUp,
  BookOpen,
  ChevronDown,
  CircleHelp,
  ClipboardPaste,
  FileText,
  FileUp,
  GraduationCap,
  LibraryBig,
  LoaderCircle,
  PartyPopper,
  Plus,
  ShieldCheck,
  Trash2,
  X,
  Languages,
  GitCompareArrows,
  ListChecks,
  CircleAlert,
} from "lucide-react";
import { api, empty, type Sample, type Doc, type Report } from "./core";
import Results from "./Results";
import logo from "./mark.svg";
import "@fontsource-variable/dm-sans";
import "@fontsource-variable/source-serif-4/wght-italic.css";
import "@fontsource-variable/noto-sans-devanagari";
import "./style.css";
import "./report.css";
import "./parity.css";
import "@fontsource-variable/noto-sans-gujarati";
import {
  hosted,
  configure,
  extractFile,
  webCompare,
  samples as defaults,
  isSample,
} from "./hosted";
import Parity from "./Parity";
const languages = [
  "English",
  "Hindi",
  "Marathi",
  "Gujarati",
  "Assamese",
  "Bengali",
  "Bodo",
  "Dogri",
  "Kannada",
  "Kashmiri",
  "Konkani",
  "Maithili",
  "Malayalam",
  "Manipuri",
  "Nepali",
  "Odia",
  "Punjabi",
  "Sanskrit",
  "Santali",
  "Sindhi",
  "Tamil",
  "Telugu",
  "Urdu",
];

function Waves() {
  return (
    <div aria-hidden className="waves">
      {[0, 1].map((side) => (
        <svg key={side} viewBox="0 0 620 400" preserveAspectRatio="none">
          {Array.from({ length: 33 }, (_, i) => (
            <path
              key={i}
              d={`M -20 ${45 + i * 7} C 145 ${70 + i * 1.5}, 125 ${330 - i * 6}, 355 ${270 - i * 1.8} S 535 ${140 + i * 4} 635 244`}
            />
          ))}
        </svg>
      ))}
    </div>
  );
}
function Paper({ second }: { second: boolean }) {
  return (
    <span aria-hidden className="paper">
      <b>{second ? "अ" : "A"}</b>
      <span>
        <ArrowUp size={16} strokeWidth={2.6} />
      </span>
    </span>
  );
}

function Editor({
  index,
  remove,
  doc,
  update,
  loading,
  error,
  onUpload,
}: {
  index: number;
  remove?: () => void;
  doc: Doc;
  update: (d: Doc) => void;
  loading: boolean;
  error: string;
  onUpload: (f: File) => void;
}) {
  const [over, drag] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const second = index > 0;
  const title =
    index > 1 ? "Version " + index : second ? "Comparison" : "Reference";
  function edit(v: Doc) {
    update({ ...v, language: doc.language });
  }
  return (
    <section
      aria-label={title}
      className={"editor " + (second ? "second " : "") + (over ? "over" : "")}
      onDragOver={(e) => {
        e.preventDefault();
        drag(true);
      }}
      onDragLeave={(e) => {
        if (
          !(e.relatedTarget instanceof Node) ||
          !e.currentTarget.contains(e.relatedTarget)
        )
          drag(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        drag(false);
        if (e.dataTransfer.files[0]) onUpload(e.dataTransfer.files[0]);
      }}
    >
      <div className="edhead" inert={loading}>
        <h2>
          <span>{"0" + (index + 1)}</span>
          {title}
          {index < 2 ? " document" : ""}
        </h2>
        <div className="edbuttons">
          <select
            aria-label={title + " language"}
            value={doc.language || ""}
            onChange={(e) => update({ ...doc, language: e.target.value })}
          >
            <option value="">Language</option>
            {languages.map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
          {remove && (
            <button
              className="icon"
              title="Remove version"
              aria-label={"Remove " + title}
              onClick={remove}
            >
              <X size={17} />
            </button>
          )}
          {doc.text && (
            <button
              className="icon"
              aria-label={"Clear " + title}
              title="Clear document"
              onClick={() => edit(empty())}
            >
              <Trash2 size={17} />
            </button>
          )}
        </div>
      </div>
      <input
        type="file"
        aria-label={"Upload " + title}
        hidden
        ref={input}
        accept=".txt,.pdf"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onUpload(f);
          e.target.value = "";
        }}
      />
      <div className="tabs" inert={loading}>
        <button
          aria-pressed={!doc.paste}
          onClick={() =>
            doc.text ? input.current?.click() : update({ ...doc, paste: false })
          }
        >
          <FileUp />
          {doc.text ? "Replace file" : "Upload file"}
        </button>
        <button
          aria-pressed={doc.paste}
          onClick={() => update({ ...doc, paste: true })}
        >
          <ClipboardPaste />
          {doc.name ? "Edit text" : "Paste text"}
        </button>
      </div>
      {loading ? (
        <div className="drop">
          <LoaderCircle className="spin" />
          Reading file…
        </div>
      ) : doc.paste ? (
        <div className="writing">
          <textarea
            dir="auto"
            aria-label={title + " text"}
            value={doc.text}
            onChange={(e) =>
              update({
                ...doc,
                text: e.target.value,
                name:
                  doc.name && !doc.name.endsWith(" • edited")
                    ? doc.name + " • edited"
                    : doc.name,
              })
            }
            placeholder={`Paste your ${title.toLowerCase()} text here…`}
          />
          <div>
            <span title={doc.name}>{doc.name || "Plain text"}</span>
            <span className={doc.text.length > 40000 ? "error" : ""}>
              {doc.text.length.toLocaleString("en-IN")} / 40,000
            </span>
          </div>
        </div>
      ) : (
        <button className="drop" onClick={() => input.current?.click()}>
          <Paper second={second} />
          <span>
            Drag & drop or <strong>browse files</strong>
          </span>
          <small>PDF or TXT · up to 5 MB</small>
        </button>
      )}
      {error && (
        <div role="alert" className="error">
          {error}
        </div>
      )}
    </section>
  );
}

function App() {
  const [docs, setDocs] = useState([empty(), empty()]);
  const [noKey, setNoKey] = useState(hosted);
  const keyInput = useRef<HTMLInputElement>(null);
  const [samples, setSamples] = useState<Sample[]>([]);
  const [errors, setErrors] = useState(["", ""]);
  const [busy, setBusy] = useState([false, false]);
  const [message, setMessage] = useState("");
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<Report[]>();
  const [modal, setModal] = useState<"samples" | "help" | "key">("samples");
  const dialog = useRef<HTMLDialogElement>(null);
  const controller = useRef<AbortController | null>(null);
  const uploading = busy.some(Boolean);
  useEffect(() => {
    if (hosted) {
      setSamples(defaults);
      const pack = defaults.find((s) => s.versions);
      if (
        pack &&
        new URLSearchParams(location.search).get("demo") === "matrix"
      ) {
        choose(pack);
        const targets = [pack.right, ...pack.versions!.map((v) => v.text)];
        Promise.all(
          targets.map((right) =>
            webCompare(pack.left, right, true, new AbortController().signal),
          ),
        )
          .then(setResult)
          .catch((e) => setMessage(e.message));
        history.replaceState(null, "", location.pathname);
      }
      return;
    }
    api<{ samples: Sample[]; configured: boolean }>("config")
      .then((data) => {
        setSamples(data.samples);
        setNoKey(!data.configured);
      })
      .catch((e) => setMessage(e.message));
  }, []);
  function open(mode: "samples" | "help" | "key") {
    setModal(mode);
    dialog.current?.showModal();
  }
  function update(i: number, d: Doc) {
    setDocs((ds) => ds.map((v, j) => (i === j ? d : v)));
    setMessage("");
    setErrors((es) => es.map((e, j) => (i === j ? "" : e)));
  }
  async function upload(i: number, file: File) {
    if (busy[i] || running) return;
    setBusy((bs) => bs.map((b, j) => j === i || b));
    try {
      if (!/\.(pdf|txt)$/i.test(file.name) || file.size > 5242880)
        throw Error("Choose a PDF or TXT up to 5 MB.");
      if (!file.size) throw Error("The file is empty.");
      const text = hosted
        ? await extractFile(file)
        : (await api<{ text: string }>("extract", file)).text;
      update(i, {
        text,
        paste: true,
        name: file.name,
        language: docs[i].language,
      });
    } catch (e) {
      setErrors((es) => es.map((v, j) => (i === j ? (e as Error).message : v)));
    } finally {
      setBusy((bs) => bs.map((b, j) => (j === i ? false : b)));
    }
  }
  function replaceDocs(next: Doc[]) {
    setDocs(next);
    setBusy(next.map(() => false));
    setErrors(next.map(() => ""));
    setMessage("");
    setResult(undefined);
  }
  const sampleReady = docs
    .slice(1)
    .every((d) => isSample(docs[0].text, d.text));
  const four = samples.find((s) => s.versions);
  async function compare(recorded = false) {
    const errs = docs.map((d) =>
      !d.text.trim()
        ? "Upload a file or paste text."
        : d.text.length > 40000
          ? "Shorten the text to 40,000 characters."
          : "",
    );
    setErrors(errs);
    if (errs.some(Boolean)) return;
    if (noKey && !sampleReady && hosted) {
      open("key");
      return;
    }
    const c = new AbortController();
    controller.current = c;
    setMessage("");
    setRunning(true);
    try {
      const data: Report[] = [];
      for (const doc of docs.slice(1)) {
        c.signal.throwIfAborted();
        const left = docs[0].text,
          right = doc.text;
        data.push(
          hosted
            ? await webCompare(left, right, recorded, c.signal)
            : await api<Report>(
                recorded ? "recorded" : "compare",
                JSON.stringify({ left, right }),
                c.signal,
              ),
        );
      }
      if (!c.signal.aborted) {
        setResult(data);
        window.scrollTo(0, 0);
      }
    } catch (e) {
      if (!c.signal.aborted) setMessage((e as Error).message);
    } finally {
      setRunning(false);
    }
  }
  function reset() {
    replaceDocs([empty(), empty()]);
    window.scrollTo(0, 0);
  }
  function choose(s: Sample) {
    replaceDocs(
      [
        { language: s.from, text: s.left },
        { language: s.to, text: s.right },
        ...(s.versions || []),
      ].map(({ language, text }) => ({
        text,
        language,
        name: s.title + " · " + language,
        paste: true,
      })),
    );
    dialog.current?.close();
    window.scrollTo(0, 0);
  }
  return (
    <>
      <header>
        <div className="bar">
          <div className="brand">
            <img src={logo} alt="" />
            Antar
          </div>
          <nav>
            <button onClick={() => open("help")}>
              <CircleHelp />
              How it works
            </button>
            <span />
            {result ? (
              <button onClick={reset}>
                <Plus />
                New comparison
              </button>
            ) : (
              <button
                className="sample"
                disabled={running || uploading}
                onClick={() => open("samples")}
              >
                <BookOpen />
                Try a sample
                <ChevronDown size={15} />
              </button>
            )}
          </nav>
        </div>
      </header>
      {result ? (
        result.length > 1 ? (
          <Parity
            reports={result}
            docs={docs}
            back={() => setResult(undefined)}
          />
        ) : (
          <Results
            result={result[0]}
            docs={docs}
            back={() => setResult(undefined)}
          />
        )
      ) : (
        <>
          <Waves />
          <main className="home">
            <div className="intro">
              <h1>
                Find what’s lost <em>in translation.</em>
              </h1>
              <p>
                Compare documents across languages to spot missing clauses,
                additions and changed values.
              </p>
            </div>
            <div className="versionbar" inert={running || uploading}>
              {four && (
                <button
                  className="four"
                  onClick={() =>
                    docs.some((d) => d.text) ? open("samples") : choose(four)
                  }
                >
                  <Languages size={17} />
                  Try four languages
                </button>
              )}
              <span />
              {hosted && (
                <button onClick={() => open("key")}>
                  {noKey ? "Connect API key" : "API key connected"}
                </button>
              )}
              <button
                disabled={docs.length >= 6}
                onClick={() => replaceDocs([...docs, empty()])}
              >
                <Plus size={16} />
                Add version
              </button>
            </div>
            <div
              className={"pair " + (docs.length > 2 ? "multi" : "")}
              inert={running}
            >
              {docs.map((d, i) => (
                <Editor
                  key={i}
                  index={i}
                  remove={
                    i > 0 && docs.length > 2 && !uploading
                      ? () => replaceDocs(docs.filter((_, j) => j !== i))
                      : undefined
                  }
                  doc={d}
                  loading={busy[i]}
                  error={errors[i]}
                  onUpload={(file) => upload(i, file)}
                  update={(d) => update(i, d)}
                />
              ))}
              {docs.length === 2 && (
                <button
                  aria-label="Swap documents"
                  className="swap"
                  title="Swap documents"
                  disabled={uploading}
                  onClick={() => {
                    setDocs([...docs].reverse());
                    setErrors([...errors].reverse());
                  }}
                >
                  <ArrowLeftRight size={19} />
                </button>
              )}
            </div>
            {noKey && (
              <p className="offline">
                {hosted ? (
                  <>
                    <button
                      disabled={running || uploading}
                      onClick={() => open("samples")}
                    >
                      Explore samples
                    </button>{" "}
                    with recorded Param 2 scores, or connect your own key for
                    live comparisons.
                  </>
                ) : (
                  "No event key configured. Choose an unchanged sample to replay recorded Param 2 scores, or add the key to .env and reload."
                )}
              </p>
            )}
            {message && (
              <div role="alert" className="alert">
                <CircleAlert />
                {message}
              </div>
            )}
            <div className="actions">
              {message && sampleReady && !noKey && (
                <button onClick={() => compare(true)}>
                  Use recorded scores for this sample
                </button>
              )}
              <button
                className="primary"
                disabled={
                  running || uploading || (!hosted && noKey && !sampleReady)
                }
                onClick={() => compare(noKey && sampleReady)}
              >
                {running ? (
                  <>
                    <LoaderCircle className="spin" />
                    Comparing passages…
                  </>
                ) : (
                  <>
                    {noKey && sampleReady
                      ? "Open recorded report"
                      : docs.length > 2
                        ? "Compare versions"
                        : "Compare documents"}
                    <ArrowRight size={19} />
                  </>
                )}
              </button>
              {running ? (
                <button onClick={() => controller.current?.abort()}>
                  Cancel
                </button>
              ) : (
                <small>
                  <ShieldCheck size={16} />
                  {hosted
                    ? "Files stay in this tab. Live comparisons send text directly to BharatGen."
                    : "Text goes to BharatGen for analysis. Antar doesn’t save your files."}
                </small>
              )}
            </div>
          </main>
        </>
      )}
      <footer>
        <span>
          <span className="dot" />
          Powered by <b>Param 2 Embedding</b>
        </span>
        <span>22 Indian languages + English</span>
      </footer>
      <dialog
        ref={dialog}
        aria-label={
          modal === "key"
            ? "Connect API key"
            : modal === "samples"
              ? "Sample documents"
              : "How it works"
        }
        onClick={(e) => {
          if (e.target === e.currentTarget) dialog.current?.close();
        }}
      >
        <div className="modal">
          <button
            aria-label="Close"
            className="close icon"
            onClick={() => dialog.current?.close()}
          >
            <X />
          </button>
          {modal === "key" ? (
            <>
              <h2>Live comparisons</h2>
              <p>
                Use your own authorized BharatGen event key. It stays in memory
                in this tab and goes only to the BharatGen embedding endpoint.
                Refresh to clear it.
              </p>
              {noKey ? (
                <form
                  className="keyform"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const value = keyInput.current!.value.trim();
                    if (!value) return;
                    configure(value);
                    keyInput.current!.value = "";
                    setNoKey(false);
                    setMessage("");
                    dialog.current?.close();
                  }}
                >
                  <input
                    ref={keyInput}
                    type="password"
                    placeholder="BharatGen API key"
                    aria-label="BharatGen API key"
                    required
                    pattern="[!-~]+"
                    autoComplete="off"
                  />
                  <button className="sample">Use key in this tab</button>
                </form>
              ) : (
                <button
                  className="choice"
                  onClick={() => {
                    configure("");
                    setNoKey(true);
                    setMessage("");
                    dialog.current?.close();
                  }}
                >
                  Disconnect and clear key
                </button>
              )}
            </>
          ) : modal === "samples" ? (
            <>
              <h2>Try a sample</h2>
              <p>
                Choose a fictional notice to load both documents. This replaces
                the current text.
              </p>
              {samples.map((s, i) => {
                const Icon =
                  [GraduationCap, LibraryBig, PartyPopper][i] || FileText;
                return (
                  <button
                    key={s.title}
                    className="choice"
                    onClick={() => choose(s)}
                  >
                    <Icon />
                    <span>
                      {s.title}
                      <small>
                        {s.from} →{" "}
                        {[
                          s.to,
                          ...(s.versions?.map((v) => v.language) || []),
                        ].join(", ")}
                      </small>
                    </span>
                    <ArrowRight />
                  </button>
                );
              })}
              {!samples.length && (
                <p>Samples unavailable. Reload the page to retry.</p>
              )}
            </>
          ) : (
            <>
              <h2>How Antar works</h2>
              {(
                [
                  [
                    FileText,
                    "Add two versions",
                    "Use one reference and up to five other versions. Language labels are optional. Check extracted text before comparing.",
                  ],
                  [
                    Languages,
                    "Compare across languages",
                    "BharatGen’s Param 2 Embedding maps every clause to a vector. Antar pairs similar clauses, even when reordered.",
                  ],
                  [
                    GitCompareArrows,
                    "Inspect the differences",
                    "Unpaired clauses appear as missing or added. Rules check digits, dates and times in paired text.",
                  ],
                  [
                    ListChecks,
                    "Verify the meaning",
                    "A close match can hide a change in meaning. Review the source wording before acting on a flag.",
                  ],
                ] as const
              ).map(([Icon, label, desc]) => (
                <div className="step" key={label}>
                  <Icon />
                  <div>
                    <b>{label}</b>
                    <p>{desc}</p>
                  </div>
                </div>
              ))}
              <small>
                Avoid confidential documents. Text goes to the event API. Only
                hashes and embeddings are cached in server memory.
              </small>
            </>
          )}
        </div>
      </dialog>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
