import csv
import io

from .field_map import auto_map_headers, guess_field_for_header

OUR_FIELDS = [
    "medication_name", "dose", "frequency", "route", "time_of_day", "prescriber", "notes",
]


def parse_csv(file_bytes: bytes):
    """Parse an uploaded CSV export into a list of row dicts mapped to our schema.

    Returns (rows, headers, mapping) where each row is a dict with all OUR_FIELDS
    keys (empty string if not found), so the preview page can render/edit them
    directly regardless of how well the auto-mapping worked.
    """
    text = file_bytes.decode("utf-8-sig", errors="replace")
    reader = csv.DictReader(io.StringIO(text))
    headers = reader.fieldnames or []
    mapping = auto_map_headers(headers)

    rows = []
    for raw_row in reader:
        row = {field: "" for field in OUR_FIELDS}
        for header, value in raw_row.items():
            if header is None:
                continue
            our_field = mapping.get(header) or guess_field_for_header(header)
            if our_field and not row.get(our_field):
                row[our_field] = (value or "").strip()
        if any(row.values()):
            rows.append(row)

    return rows, headers, mapping
