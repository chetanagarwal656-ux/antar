"""Text-only document input. Preserve original wording for human review."""

import re
import unicodedata

import pymupdf

MAX_BYTES = 5 * 1024 * 1024
MAX_CHARS = 40000
MAX_CLAUSES = 160

# Avoid splitting decimals, common abbreviated honorifics and numbered bullets.
LIST = re.compile(r"^\s*(?:[-•●▪*–]\s+|\(?\d{1,3}[.)]\s+)")
SENTENCE = re.compile(
    r"(?<=[।॥!?。])\s*|(?<!\bMr\.)(?<!\bMs\.)(?<!\bDr\.)(?<!\bRs\.)(?<!\bMrs\.)(?<!\bNo\.)(?<!\bरु\.)(?<=\.)\s+",
    re.IGNORECASE,
)


def segment(text: str) -> list[str]:
    if len(text) > MAX_CHARS:
        raise ValueError("Use up to 40,000 characters per document.")
    lines = []
    for line in unicodedata.normalize("NFC", text).splitlines():
        line = LIST.sub("", line).strip()
        lines.extend(s.strip() for s in SENTENCE.split(line) if s.strip())

    lines = [x for x in lines if any(c.isalnum() for c in x)]
    if not lines:
        raise ValueError("Add readable text to both documents.")
    if len(lines) > MAX_CLAUSES:
        raise ValueError(
            f"Found {len(lines)} clauses. Compare up to {MAX_CLAUSES} per side at a time."
        )
    if any(len(s.encode()) > 1900 for s in lines):
        raise ValueError(
            "A passage is too long. Split long paragraphs into shorter lines."
        )
    return lines


def extract(data: bytes) -> str:
    if len(data) > MAX_BYTES:
        raise ValueError("Choose a PDF or TXT file under 5 MB.")
    if not data.startswith(b"%PDF-"):
        try:
            text = data.decode("utf-8-sig")
        except UnicodeDecodeError:
            raise ValueError("Choose a text PDF or a UTF-8 TXT file.") from None
        if "\0" in text:
            raise ValueError("Choose a text PDF or a UTF-8 TXT file.")
    else:
        try:
            with pymupdf.open(stream=data, filetype="pdf") as pdf:
                if pdf.needs_pass:
                    raise ValueError("Unlock the PDF before uploading.")
                if len(pdf) > 50:
                    raise ValueError("Use a PDF of up to 50 pages.")
                chunks = []
                for page in pdf:
                    blocks = page.get_text("blocks", sort=True)
                    content = []
                    for *_, body, idx, kind in blocks:
                        if kind != 0:
                            continue
                        # Rejoin lines wrapped by the PDF layout within a text block.
                        content.append(
                            re.sub(
                                r"(?<![.?!।])\n(?!\s*(?:\d{1,3}[.)]|[•●▪-])\s)",
                                " ",
                                body.strip(),
                            )
                        )
                    page_text = "\n".join(content)
                    if not page_text.strip() and page.get_images():
                        raise ValueError(
                            f"Page {page.number + 1} has no selectable text. Paste the text instead."
                        )
                    chunks.append(page_text)
                    if sum(map(len, chunks)) > MAX_CHARS:
                        raise ValueError(
                            "PDF exceeds 40,000 characters. Try a shorter excerpt."
                        )
                text = "\n".join(chunks)
        except (RuntimeError, pymupdf.FileDataError, pymupdf.EmptyFileError):
            raise ValueError(
                "This PDF could not be opened. Try another file or paste the text."
            ) from None
    if not text.strip() or text.count("\ufffd") > max(2, len(text) / 50):
        raise ValueError(
            "No readable text found. Use a selectable-text PDF or paste the text."
        )
    if len(text) > MAX_CHARS:
        raise ValueError("Use up to 40,000 characters per document.")
    return text.strip()
