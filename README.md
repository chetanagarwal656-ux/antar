# Antar · अंतर

**Find what’s lost in translation.** Antar helps a college, public office or publisher check whether a notice gives readers the same information in two languages. Compare two versions, inspect the original passages together and print the flagged clauses for a reviewer.

Built for BharatGen Embeddathon 2026 at IIT Bombay Techfest. The only AI model is **BharatGen Param 2 Embedding**.

![Antar document comparison workspace](extra/home.png)

## Try the scholarship notice

Select **Try a sample → Merit scholarship** and compare the documents. The Hindi version omits the fee waiver and appeal provision. It also changes the deadline from 31 December to 20 December. The report should show six of eight reference clauses paired (75% coverage), including the changed date. Expand a row to see its evidence or select a status to filter the report.

Choose **Edit documents** and replace २० दिसंबर with ३१ दिसंबर. With live API access, compare again to see the date flag clear. The other samples cover an extra library rule in Marathi and changes to a festival notice.

![Example scholarship comparison with the supplied fictional notices](extra/report.png)

## Start locally

Use Python 3.13 and Node.js 24 with npm. Clone the repository, then open a terminal in its root.

On Windows, double-click **Start-Antar.cmd** for first-time setup and launch. Open [Antar locally](http://127.0.0.1:8721). Keep the terminal running. A fresh checkout works in sample replay mode without credentials.

For live comparisons, create a local `.env` from `.env.example` and put your own authorized event key after `BHARATGEN_API_KEY=`. Reload the browser. Never put a real key in source files, screenshots or a public repository. The server reads the key from the environment first, then the local file.

### Manual setup

```sh
python -m venv .venv
# Windows PowerShell
.\.venv\Scripts\Activate.ps1
# On macOS or Linux use source .venv/bin/activate instead
python -m pip install -r requirements.txt
npm ci
npm run build
python -m uvicorn src.main:app --host 127.0.0.1 --port 8721
```

Open http://127.0.0.1:8721. Run `npm run build` after changing the UI. Restart the Python process after changing server code. The local app serves its own fonts, icons and compiled assets.

### Live mode and sample replay

- **Compare documents** sends the text of uncached clauses to the official event API. Access depends on the event endpoint and the validity of your key. Avoid sensitive or confidential inputs. Keep this local server on loopback so others cannot spend your quota.
- **Open recorded report** is available for unchanged built-in examples when no key is configured. If a live request fails on a sample, you can explicitly choose recorded scores. The server verifies the exact input pair, uses a saved matrix measured with Param 2 and recomputes the report. Replays are labelled in the UI and JSON export. Other inputs require live access.
- Files are processed in memory. The server retains a bounded in-memory cache of hashed clauses and embeddings. It saves no user documents. Browser exports contain the texts, so handle them accordingly.

## Comparison method

1. Paste text or upload UTF-8 TXT or selectable-text PDF. Read through the editable extraction, especially for columns and tables. One independent requirement per line works best.
2. Normalize Unicode, strip common list markers and split passages using line and sentence boundaries, including the danda. Rejoin wrapped PDF lines within text blocks where possible.
3. Embed both sets of passages as documents. Normalize each vector and compute every cross-document cosine similarity with NumPy.
4. Use SciPy maximum-weight assignment with unpaired options. Each pairing contributes the square of the positive excess above 0.72. This favors strong matches over weak competing ones and allows reordering. The cutoffs were chosen on the three built-in samples.
5. Flag unpaired text on either side as **Missing** or **Added**. A pair below 0.80 or with less than a 0.045 margin over a competing match gets **Review** for nonidentical text. Deterministic checks flag differing digit-based quantities, percentages, dates and times as **Changed**, with ambiguity noted in the expanded row.
6. **Coverage** is the percentage of reference clauses assigned a counterpart. A changed clause still has a counterpart. Cosine values are similarity scores, not probabilities. Review the source wording before acting.

Print the current clause view or save it as PDF using the browser. JSON includes every row, original passages, numeric differences, scores and the similarity matrix. Matrix row and column numbers in the UI start at 1. JSON indices start at 0.

## Every model call

All calls go through [src/embeddings.py](src/embeddings.py). There are no AI calls for segmentation, file reading, date checks, alignment, reranking, translation or text generation.

| Trigger | Operation |
| --- | --- |
| POST /api/compare | Embed unique uncached clauses from both documents in batches of up to 12. |
| python -m evaluation.run | Run the same live comparison pipeline against the synthetic evaluation set. |
| python -m evaluation.record | Refresh recorded similarities for the three built-in examples with the same client. |
| Live browser tests | Exercise /api/compare with samples and edited inputs. |

The sole external inference request is `POST https://api-3cf4b59f.bharatgen.com/v1/embeddings` using server-side bearer authentication, model ID `param2-embedding`, and `input` containing a list of strings. The response supplies 2,048-dimensional vectors. Each new passage uses the same configuration with no task prompt. Transport failures, server errors and rate limits can trigger up to two retries. Rejected batches may be split. The cache holds up to 1,500 entries per process. Sample replay, uploads and report export make no inference calls.

## Evaluation

We tested English, Hindi and Marathi on **12 synthetic notice comparisons** separate from the three calibration examples. Each of six English originals has a Hindi and Marathi counterpart.

| Measure | Result |
| --- | ---: |
| Correct links among 84 translated pairs | 84/84 |
| Keyword baseline on the same pairs | 5/84 |
| Correctly flagged omissions | 12/12 |
| Correctly flagged additions | 12/12 |
| Correctly flagged numerical discrepancies | 16/16 |
| Unchanged pairs immediately marked matched | 66/68 |
| Unchanged pairs deferred to human review | 2/68 |

These controlled examples contain short clauses with a single counterpart. They do not measure performance on arbitrary real documents. See [evaluation notes](evaluation/README.md), [test inputs](evaluation/cases.json) and [full returned results](evaluation/results.json).

### Reproduce

In the activated environment after building the UI, run these commands from the repository root.

```sh
python -m pip install -r requirements-dev.txt
python -m pytest -q
ruff check src tests evaluation
npm test
python -m evaluation.run
```

The Python tests need no credentials. The browser suite starts its own server on port 8722 and uses installed Chrome, an authorized key and network access. For Playwright Chromium, install it with `npx playwright install chromium` and set `PW_CHANNEL=chromium`. The evaluation command makes live requests and replaces results.json only after all comparisons succeed.

## Limits and next steps

- Up to 5 MiB, 50 PDF pages, 40,000 characters, 160 clauses per side and 1,900 UTF-8 bytes per passage. Split longer inputs into sections. No OCR. Scans, tables, custom fonts and broken reading order can cause extraction problems.
- Alignment is one-to-one. Split or merged sentences can appear missing. Highly similar but opposite statements, changes in units, number words and altered conditions can escape detection. Review critical passages even if marked matched.
- The model covers 22 scheduled Indian languages and English. Date, time and number rules target common English, Hindi and Marathi formats. Numeric dates use day-first or ISO order. Other languages need further testing.
- The next priorities are reviewer-labelled public notices, split and merged clauses, and a multi-language coverage view.

## Credits

[BharatGen](https://bharatgen.com/models/text/param-2-embedding/) for Param 2 Embedding and event API access. The comparison examples and evaluation notices are original fictional fixtures. Development used Codex for coding and testing. The application uses FastAPI, Uvicorn, HTTPX, python-dotenv, NumPy, SciPy, PyMuPDF, React, TypeScript, Vite, Lucide, Fontsource (DM Sans, Source Serif 4 and Noto Sans Devanagari), Playwright, pytest, Ruff and Prettier. Dependency versions are in the repository manifests.
