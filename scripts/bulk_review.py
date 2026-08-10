"""Turn a folder of per-patient medication PDFs (e.g. from scrape_office_ally.py,
or ones you saved by hand) into ONE spreadsheet for review, instead of
reviewing each patient one at a time in the web app.

Why a spreadsheet and not a direct database import: these PDFs are usually
OCR'd screen captures (see app/importers/office_ally_ocr.py for why), and OCR
makes mistakes. Dumping straight into the database would mean occasionally
wrong medication data with no review step, which isn't acceptable. This
script's output is meant to be opened in Excel/Sheets, corrected, and then
either:
  (a) re-imported per patient via the web app's CSV import (the column names
      below already match what it auto-detects), or
  (b) used as the source file for your own Charm EHR import/migration.

USAGE
-----
    python scripts/bulk_review.py ./scraped_pdfs --out bulk_review.csv

Each PDF's filename (minus extension) is used as the patient identifier in
the output -- name your files something recognizable, e.g. "Wilson_Erin.pdf".
"""
import argparse
import csv
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.importers.pdf_importer import parse_pdf  # noqa: E402

OUTPUT_COLUMNS = [
    "patient_file", "medication_name", "dose", "frequency", "route",
    "time_of_day", "prescriber", "notes", "extraction_mode", "source_text",
]


def process_folder(folder: Path):
    all_rows = []
    pdf_files = sorted(folder.glob("*.pdf"))
    if not pdf_files:
        print(f"No PDFs found in {folder}")
        return all_rows

    for pdf_path in pdf_files:
        print(f"Processing {pdf_path.name} ...")
        file_bytes = pdf_path.read_bytes()
        try:
            rows, mode, raw_blocks = parse_pdf(file_bytes)
        except Exception as exc:  # noqa: BLE001 - keep going across the batch
            print(f"  FAILED to parse {pdf_path.name}: {exc}")
            continue

        print(f"  {len(rows)} rows extracted (mode={mode})")
        for i, row in enumerate(rows):
            all_rows.append(
                {
                    "patient_file": pdf_path.stem,
                    "medication_name": row.get("medication_name", ""),
                    "dose": row.get("dose", ""),
                    "frequency": row.get("frequency", ""),
                    "route": row.get("route", ""),
                    "time_of_day": row.get("time_of_day", ""),
                    "prescriber": row.get("prescriber", ""),
                    "notes": row.get("notes", ""),
                    "extraction_mode": mode,
                    "source_text": (raw_blocks[i] if raw_blocks else "")[:500],
                }
            )
    return all_rows


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("folder", help="Directory of per-patient PDF files")
    parser.add_argument("--out", default="bulk_review.csv", help="Output CSV path")
    args = parser.parse_args()

    folder = Path(args.folder)
    if not folder.is_dir():
        print(f"Not a directory: {folder}")
        sys.exit(1)

    rows = process_folder(folder)
    if not rows:
        print("Nothing extracted -- nothing written.")
        sys.exit(1)

    out_path = Path(args.out)
    with out_path.open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=OUTPUT_COLUMNS)
        writer.writeheader()
        writer.writerows(rows)

    print(f"\nWrote {len(rows)} rows across {len(set(r['patient_file'] for r in rows))} patients to {out_path}")
    print("Open this in Excel/Sheets, fix anything OCR got wrong (cross-check with source_text), then either:")
    print("  - re-import corrected rows per patient via the web app's CSV import, or")
    print("  - use this file as your source for importing into Charm EHR.")


if __name__ == "__main__":
    main()
