"""Header aliases used to auto-map an EHR export's columns onto our schema.

Office Ally's exact export column names weren't available when this was built,
so this list covers common medication-list header names seen across EHR/EMR
systems. Add more aliases here as real exports are tested against the app.
"""

FIELD_ALIASES = {
    "medication_name": [
        "medication", "medication name", "drug", "drug name", "med", "med name", "name",
    ],
    "dose": [
        "dose", "dosage", "strength",
    ],
    "frequency": [
        "frequency", "freq", "sig", "directions", "instructions", "how to take",
    ],
    "route": [
        "route", "route of administration",
    ],
    "time_of_day": [
        "time", "time of day", "administration time", "schedule",
    ],
    "prescriber": [
        "prescriber", "prescribing provider", "provider", "doctor", "ordering provider",
    ],
    "notes": [
        "notes", "comment", "comments", "remarks",
    ],
}


def normalize(header: str) -> str:
    return " ".join(header.strip().lower().replace("_", " ").split())


def guess_field_for_header(header: str):
    norm = normalize(header)
    for field, aliases in FIELD_ALIASES.items():
        if norm in aliases:
            return field
    return None


def auto_map_headers(headers):
    """Return {csv_header: our_field_or_None} for each header in the export."""
    mapping = {}
    for header in headers:
        mapping[header] = guess_field_for_header(header)
    return mapping
