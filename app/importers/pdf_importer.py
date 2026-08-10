import io

import pdfplumber

from .field_map import guess_field_for_header
from .office_ally_ocr import looks_like_office_ally_med_screen, ocr_pdf_text, parse_office_ally_screen

OUR_FIELDS = [
    "medication_name", "dose", "frequency", "route", "time_of_day", "prescriber", "notes",
]

# Lines that are almost certainly page furniture, not medication data.
NOISE_PREFIXES = ("page ", "printed ", "confidential", "report generated")


def _row_from_table_row(headers, values):
    row = {field: "" for field in OUR_FIELDS}
    for header, value in zip(headers, values):
        if not header:
            continue
        our_field = guess_field_for_header(header)
        if our_field and value and not row.get(our_field):
            row[our_field] = str(value).strip()
    return row


def _parse_tables(pdf):
    rows = []
    found_any_table = False
    for page in pdf.pages:
        for table in page.extract_tables():
            if not table or len(table) < 2:
                continue
            headers = [str(h or "").strip() for h in table[0]]
            found_any_table = True
            for raw_row in table[1:]:
                row = _row_from_table_row(headers, raw_row)
                if any(row.values()):
                    rows.append(row)
    return rows, found_any_table


def _parse_text_lines(pdf):
    """Fallback when the PDF has no extractable tables: one row per non-empty
    line, dumped into medication_name for the user to split/clean up in the
    preview screen. This intentionally does not guess dose/frequency from
    free text, since a wrong guess is worse than an empty field here.
    """
    rows = []
    for page in pdf.pages:
        text = page.extract_text() or ""
        for line in text.splitlines():
            line = line.strip()
            if not line:
                continue
            if line.lower().startswith(NOISE_PREFIXES):
                continue
            row = {field: "" for field in OUR_FIELDS}
            row["medication_name"] = line
            rows.append(row)
    return rows


def parse_pdf(file_bytes: bytes):
    """Parse an uploaded PDF export into a list of row dicts mapped to our schema.

    Tries, in order:
      1. A real text layer with extractable tables (a genuine CSV-like PDF export).
      2. Office Ally's "Patient Chart -> Medications" screen capture, which has
         NO text layer (it's a rasterized screenshot) and needs OCR. This is
         the format Office Ally actually produces today, and OCR output WILL
         contain errors, so results always go through the review screen.
      3. Plain per-line text dump as a last-resort fallback for anything else.

    Returns (rows, mode, raw_blocks) where mode is one of
    "table" | "ocr_office_ally" | "text_fallback", and raw_blocks is a list of
    the original OCR text each row was drawn from (only set for ocr_office_ally,
    so the review screen can show it next to the editable fields).
    """
    with pdfplumber.open(io.BytesIO(file_bytes)) as pdf:
        rows, found_table = _parse_tables(pdf)
        if found_table and rows:
            return rows, "table", None

    ocr_text = ocr_pdf_text(file_bytes)
    if looks_like_office_ally_med_screen(ocr_text):
        rows, raw_blocks = parse_office_ally_screen(ocr_text)
        if rows:
            return rows, "ocr_office_ally", raw_blocks

    with pdfplumber.open(io.BytesIO(file_bytes)) as pdf:
        return _parse_text_lines(pdf), "text_fallback", None
