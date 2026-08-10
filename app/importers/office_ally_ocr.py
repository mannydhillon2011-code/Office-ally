"""Parser for Office Ally's "Patient Chart -> Medications" screen, saved/printed
to PDF. That export has no text layer (it's a rasterized screen capture), so
every row here comes from OCR and WILL contain occasional errors -- misread
digits, merged columns, a stray "O" instead of "0". This parser produces a
best-effort draft; it is intentionally paired with a mandatory human review
screen (see routes.import_pdf / templates/import_preview.html) rather than
writing straight to the database, because silently trusting OCR output for
medication data is not acceptable.
"""
import io
import re

import pymupdf
import pytesseract
from PIL import Image

OUR_FIELDS = [
    "medication_name", "dose", "frequency", "route", "time_of_day", "prescriber", "notes",
]

ANCHOR_RE = re.compile(r"Edit\s+([PC])\s+(\d{1,2}/\d{1,2}/\d{4})")
SIG_RE = re.compile(r"Sig:\s*\[?\+?\]?\s*(.+?)\s*Amount:", re.DOTALL | re.IGNORECASE)
AMOUNT_RE = re.compile(r"Amount:\s*([0-9OoIl]+)")
REFILL_RE = re.compile(r"Refill:\s*([0-9OoIl]+)")
PHARMACY_RE = re.compile(r"Pharmacy:\s*(.+?)(?:\n\s*\n|Edit\s+[PC]\s|\Z)", re.DOTALL | re.IGNORECASE)
STATUS_RE = re.compile(r"\b(Active|Inactive|Discontinued|Completed|Expired)\b", re.IGNORECASE)
PROVIDER_RE = re.compile(r"([A-Z][a-zA-Z.'-]+\s+[A-Z][a-zA-Z.'-]+),?\s*(CNP|MD|DO|NP|PA|RN|CRNP)\b")

NAME_SKIP_PREFIXES = (
    "sig", "amount", "refill", "pharmacy", "active", "inactive", "provider",
    "type", "encounter", "drug", "status", "comments", "edit",
)
NAME_HINT_WORDS = (
    "mg", "mcg", "iu", "%", "oral", "tablet", "capsule", "patch", "liquid",
    "cap", "tab", "cream", "injection", "solution", "extended", "release",
)


def _digit_fix(token: str) -> str:
    """OCR sometimes reads 0 as O or 1 as I/l in these numeric fields."""
    return token.upper().replace("O", "0").replace("I", "1").replace("L", "1")


def _score_name_line(line: str) -> int:
    stripped = line.strip(" .'\"‘’“”")
    if not stripped or len(stripped) < 3:
        return -1
    lowered = stripped.lower()
    if lowered.startswith(NAME_SKIP_PREFIXES):
        return -1
    if re.fullmatch(r"[\d\s\-.,#]+", stripped):
        return -1
    if "walgreens" in lowered or "rosedale" in lowered or "pharmacy" in lowered:
        return -1
    score = sum(1 for hint in NAME_HINT_WORDS if hint in lowered)
    if stripped.isupper() and len(stripped.split()) <= 8:
        score += 1
    return score


def _best_name_candidate(text: str) -> str:
    best_line, best_score = "", 0
    for line in text.splitlines():
        score = _score_name_line(line)
        if score > best_score:
            best_line, best_score = line, score
    return _clean_name(best_line)


def _clean_name(line: str) -> str:
    # Strip trailing OCR icon/symbol artifacts and leading junk characters.
    line = re.sub(r"[\"'‘’“”]?\s*(fs|nfs|ms|rx|W|M)\s*$", "", line.strip())
    line = line.strip(" .'\"‘’“”-")
    return line


def _inline_name(block_after_ids: str) -> str:
    """For 'C' rows the drug name is often on the same line as the anchor,
    right after the id tokens and before 'Sig:'. Returns '' if not found."""
    sig_pos = block_after_ids.lower().find("sig:")
    if sig_pos == -1:
        return ""
    candidate = block_after_ids[:sig_pos]
    # Drop leading id-like tokens (digits / short OCR-garbled tokens).
    candidate = re.sub(r"^[\s]*([\w$]{2,15}\s+){0,2}", "", candidate, count=0)
    return _best_name_candidate(candidate) or _clean_name(candidate.strip())


def ocr_pdf_text(file_bytes: bytes) -> str:
    doc = pymupdf.open(stream=file_bytes, filetype="pdf")
    pages_text = []
    for page in doc:
        pix = page.get_pixmap(dpi=300)
        img = Image.open(io.BytesIO(pix.tobytes("png")))
        pages_text.append(pytesseract.image_to_string(img))
    return "\n".join(pages_text)


def looks_like_office_ally_med_screen(text: str) -> bool:
    return len(ANCHOR_RE.findall(text)) >= 1


def parse_office_ally_screen(text: str):
    """Returns (rows, raw_blocks) -- rows matches OUR_FIELDS, raw_blocks holds
    the OCR text each row was drawn from so a reviewer can cross-check it
    against the original PDF without needing both open side by side."""
    matches = list(ANCHOR_RE.finditer(text))
    if not matches:
        return [], []

    rows = []
    raw_blocks = []
    header_text = text[: matches[0].start()]

    for i, m in enumerate(matches):
        block_start = m.end()
        block_end = matches[i + 1].start() if i + 1 < len(matches) else len(text)
        block = text[block_start:block_end]

        name = _inline_name(block)
        if not name:
            prev_text = header_text if i == 0 else text[matches[i - 1].end():m.start()]
            # The name for a "P" row is typically the tail of the block that
            # precedes this anchor (it's rendered as a header above the row).
            name = _best_name_candidate(prev_text)

        sig_match = SIG_RE.search(block)
        frequency = re.sub(r"\s+", " ", sig_match.group(1)).strip() if sig_match else ""

        amount_match = AMOUNT_RE.search(block)
        refill_match = REFILL_RE.search(block)
        pharmacy_match = PHARMACY_RE.search(block)
        status_match = STATUS_RE.search(block)
        provider_match = PROVIDER_RE.search(block)

        notes_parts = []
        if amount_match:
            notes_parts.append(f"Amount: {_digit_fix(amount_match.group(1))}")
        if refill_match:
            notes_parts.append(f"Refill: {_digit_fix(refill_match.group(1))}")
        if status_match:
            notes_parts.append(f"Status: {status_match.group(1).title()}")
        if pharmacy_match:
            pharmacy_text = re.sub(r"\s+", " ", pharmacy_match.group(1)).strip()
            if pharmacy_text:
                notes_parts.append(f"Pharmacy: {pharmacy_text}")

        row = {field: "" for field in OUR_FIELDS}
        row["medication_name"] = name
        row["frequency"] = frequency
        row["prescriber"] = provider_match.group(0) if provider_match else ""
        row["notes"] = " | ".join(notes_parts)

        rows.append(row)
        raw_blocks.append(m.group(0) + block[:300])

    return rows, raw_blocks
