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

### 1. `scripts/scrape_office_ally.py`

Uses two URLs confirmed from real screenshots of this practice's Office Ally
account:
- the patient list (`ManagePatients.aspx`, with a "Show All" control), and
- the fact that a patient's Medications screen is reachable directly by URL
  once you have their Patient ID (`PatientChart_Medications.aspx?...&PID=...`)
  -- no need to click through each chart individually.

**Login is done by hand, on purpose.** The script never types your username
or password anywhere -- it opens a real, visible browser window, and waits
for you to log in yourself (including 2FA/CAPTCHA if your account has any)
before it takes over. This sidesteps guessing login-field selectors on a
live account, and means no credentials are ever read or stored by this
script or any config file.

What's *not* yet verified: the exact table markup on the patient list page.
The script's `PATIENT_ROW_SELECTOR` is written to work against a plain HTML
table, which is how ASP.NET grids like this one typically render, but it
hasn't been run against the real page yet -- if it comes back with zero or
wrong patients, that's the first thing to check (see the script's docstring
for how).

Also worth doing before relying on this long-term: automated/bot access may
be against Office Ally's Terms of Service, and it's worth asking their
support whether a bulk or API export already exists for the Medications tab
-- that would be faster and far more reliable than screen-scraping. Also
note the patient list is practice-wide (all of Prime Medical), not scoped to
one provider -- use `--last-names-file` to restrict which patients get
scraped if you don't want everyone.

```bash
playwright install chromium
python3 scripts/scrape_office_ally.py --out-dir ./scraped_pdfs --limit 5
```

A browser window opens; log in normally, then press Enter in the terminal to
continue. Start with `--limit 5` so you can watch the first few patients run
correctly before pointing it at the full list.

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
