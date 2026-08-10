# Medication Tracker

A local web app for tracking patient medications day by day, and generating:

- a **weekly PDF per patient** combining that patient's medications for the week, and
- a **combined weekly PDF for all patients** in one document.

It can also import medication lists exported from Office Ally, including the
"Patient Chart -> Medications" screen saved/printed to PDF.

## Setup

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

The PDF importer needs Tesseract OCR installed as a system package (Office
Ally's medication screen has no selectable text -- see "Why OCR" below):

```bash
# Debian/Ubuntu
sudo apt-get install tesseract-ocr

# macOS
brew install tesseract
```

## Running

```bash
python3 run.py
```

Then open http://127.0.0.1:5000. Data is stored locally in `instance/medications.db` (SQLite).

## Using it

1. **Add patients** from the home page.
2. **Add medications** either:
   - Manually, per patient/day, or
   - By importing a CSV or PDF export from Office Ally (`Import` in the nav bar).
3. Every import goes through a **review screen** before anything is saved --
   edit any field, uncheck "Keep" to drop a row, then save.
4. **Reports** page: download a weekly PDF for one patient, or a combined
   weekly PDF for every patient.

## Why OCR, and why review matters

Office Ally's Medications screen, when saved to PDF, is a rasterized
screenshot with no real text layer -- there's nothing to copy/paste, so the
importer runs OCR (Tesseract) on it. OCR is not perfect: digits get
misread, columns can bleed into each other, and drug names occasionally come
out garbled. `app/importers/office_ally_ocr.py` documents the exact heuristics
used to split the screen into per-medication rows.

**Because of this, imported rows are a draft, not a fact.** The review screen
shows the original OCR text under each row specifically so you can cross-check
without re-opening the source file. Treat every OCR-derived row as
unconfirmed until a person has looked at it -- this matters for medication
data in a way it wouldn't for, say, a mailing list.

If Office Ally has an actual data export (CSV, not a screen print) for the
Medications tab, use that instead -- `app/importers/csv_importer.py` will
auto-map common column names (Medication/Drug Name, Dose/Dosage, Sig/Frequency/
Directions, Route, Prescriber/Provider, Notes) and skips OCR entirely, which
is both faster and far more accurate.

## Bulk workflow: scraping Office Ally + reviewing many patients at once

For pulling medication lists for your whole patient panel instead of one
chart at a time, two scripts under `scripts/` chain together:

### 1. `scripts/scrape_office_ally.py` (skeleton -- needs your selectors)

Logs into Office Ally with Playwright and saves each patient's Medications
screen as a PDF. **This is deliberately left as a skeleton**, not a finished
script: it was written without access to Office Ally's real login page or
patient list page, and hardcoding guessed selectors against a live system
holding real patient data isn't something to do blind. The script's docstring
explains how to fill in the ~4 real selectors yourself in about 5 minutes
using `playwright codegen` (records your clicks as code, no coding required).

It reads credentials from environment variables (`OFFICE_ALLY_USERNAME` /
`OFFICE_ALLY_PASSWORD`, or a local `.env` file -- see `.env.example`) --
never paste credentials into a chat or commit them to this repo.

Also worth doing before relying on this long-term: automated/bot access may
be against Office Ally's Terms of Service, and it's worth asking their
support whether a bulk or API export already exists for the Medications tab
-- that would be faster and far more reliable than screen-scraping.

```bash
playwright install chromium
export OFFICE_ALLY_USERNAME=...
export OFFICE_ALLY_PASSWORD=...
python3 scripts/scrape_office_ally.py --out-dir ./scraped_pdfs --limit 5 --headed
```

Start with `--limit 5 --headed` so you can watch it run before pointing it at
your full panel.

### 2. `scripts/bulk_review.py`

Takes the whole folder of scraped PDFs and runs them through the same OCR
parser as the web app, writing **one CSV** (`bulk_review.csv`) with every
patient's rows, the extraction mode, and the source OCR text for cross-check
-- instead of reviewing each patient one at a time in the browser.

```bash
python3 scripts/bulk_review.py ./scraped_pdfs --out bulk_review.csv
```

Open that CSV in Excel/Sheets, correct anything OCR got wrong, then either:

- **re-import** the corrected rows per patient through this app's CSV import
  (the column headers already match what it auto-detects), or
- **use it as your source file for Charm EHR** -- this app doesn't push data
  into Charm directly (no Charm API/credentials were available when this was
  built), but a clean, corrected CSV per patient is exactly what you'd feed
  into Charm's own import tool or hand-enter from.

## Project layout

```
app/
  models.py              Patient, MedicationEntry (SQLite via SQLAlchemy)
  routes.py               all Flask routes
  importers/
    csv_importer.py       generic CSV export parser (header auto-mapping)
    pdf_importer.py        PDF entry point: tables -> Office Ally OCR -> line fallback
    office_ally_ocr.py     OCR + parsing tuned to Office Ally's Medications screen
  reports/
    pdf_generator.py       weekly PDF (per patient) and combined all-patients PDF
  templates/               Jinja2 templates
scripts/
  scrape_office_ally.py    Playwright login+scrape skeleton (needs your selectors)
  bulk_review.py           batch OCR -> one CSV for review across many patients
```

## Known limitations

- OCR accuracy on Office Ally's screen-print PDFs is good but not perfect --
  always review before trusting a row (see above).
- `scrape_office_ally.py` needs your Office Ally login/patient-list selectors
  filled in before it will run (see the script's docstring).
- No direct push to Charm EHR -- output is a clean CSV/PDF you feed into
  Charm's own tools, since no Charm API access was available when this was built.
