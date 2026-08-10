"""Log into Office Ally and save each patient's Medications screen as a PDF,
so the whole patient panel can be pulled without opening each chart by hand.

WHY THIS IS A SKELETON, NOT A FINISHED SCRIPT
-----------------------------------------------
This was written without access to Office Ally's actual login page or patient
list page -- only a screenshot of the Medications tab was available. Every
CSS selector below is a documented placeholder (marked TODO) that you need to
fill in yourself by recording your own session, because:
  - Guessing selectors for a live system holding real patient data risks
    submitting malformed requests or hitting the wrong element.
  - Office Ally's DOM is exactly the kind of thing that changes without
    notice; hardcoding a guess would silently break instead of failing loudly.

HOW TO FILL IN THE SELECTORS (about 5 minutes, no coding)
-----------------------------------------------------------
1. `pip install playwright && playwright install chromium`
2. Run:  playwright codegen https://www.officeally.com
   This opens a real browser and records every click/type as Python code.
3. Log in manually, click into a patient's chart, click Medications.
4. Copy the selectors Playwright recorded (e.g. page.fill("#username", ...))
   into the TODO spots below.

CREDENTIALS
-----------
Never paste your Office Ally username/password into a chat session or commit
them to this repo. Set them as environment variables before running:
    export OFFICE_ALLY_USERNAME="..."
    export OFFICE_ALLY_PASSWORD="..."
(or put them in a local .env file that is in .gitignore -- see .env.example)

RATE LIMITING / TERMS OF SERVICE
---------------------------------
Automated/bot access may be against Office Ally's Terms of Service -- check
your agreement before running this at scale. This script adds a delay
between patients (SCRAPE_DELAY_SECONDS) specifically to avoid hammering
their servers; do not remove it. Consider asking Office Ally support whether
a bulk/API export exists before relying on scraping long-term.

USAGE
-----
    python scripts/scrape_office_ally.py --out-dir ./scraped_pdfs --limit 5

Start with --limit 5 and --headed (see below) the first time, and watch it
run, before pointing it at your full patient panel.
"""
import argparse
import os
import sys
import time
from pathlib import Path

try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    pass

try:
    from playwright.sync_api import sync_playwright
except ImportError:
    print("Playwright isn't installed. Run: pip install playwright && playwright install chromium")
    sys.exit(1)

OFFICE_ALLY_LOGIN_URL = "https://practicemate.officeally.com/"  # TODO: confirm exact login URL
SCRAPE_DELAY_SECONDS = 2.0  # be polite; do not remove


def login(page, username: str, password: str) -> None:
    page.goto(OFFICE_ALLY_LOGIN_URL)
    # TODO: replace with the real selectors from `playwright codegen`, e.g.:
    #   page.fill("#txtUserName", username)
    #   page.fill("#txtPassword", password)
    #   page.click("#btnLogin")
    raise NotImplementedError(
        "Fill in the real login selectors (see the module docstring) before running this."
    )


def list_patients(page) -> list[dict]:
    """Return a list of {"id": ..., "name": ...} for every active patient.

    TODO: navigate to Office Ally's patient list screen and scrape rows.
    If the list is paginated, loop over pages here. If Office Ally has a
    'Patient List' export or search-all view, prefer that over walking
    pagination one click at a time -- it's faster and gentler on their site.
    """
    raise NotImplementedError("Fill in patient-list scraping (see module docstring).")


def save_patient_medications_pdf(page, patient: dict, out_dir: Path) -> Path:
    """Navigate to one patient's Medications tab and save it as a PDF.

    TODO: replace with the real navigation for a single patient's chart, e.g.:
        page.goto(f"https://.../PatientChart?patientId={patient['id']}")
        page.click("text=Medications")
    """
    raise NotImplementedError("Fill in per-patient medications navigation (see module docstring).")

    # Once navigation works, this part is already correct:
    # out_path = out_dir / f"{patient['name'].replace(' ', '_')}_{patient['id']}.pdf"
    # page.pdf(path=str(out_path), format="Letter")
    # return out_path


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--out-dir", default="./scraped_pdfs", help="Where to save per-patient PDFs")
    parser.add_argument("--limit", type=int, default=None, help="Only process the first N patients (test with this first!)")
    parser.add_argument("--headed", action="store_true", help="Show the browser window instead of running headless")
    args = parser.parse_args()

    username = os.environ.get("OFFICE_ALLY_USERNAME")
    password = os.environ.get("OFFICE_ALLY_PASSWORD")
    if not username or not password:
        print("Set OFFICE_ALLY_USERNAME and OFFICE_ALLY_PASSWORD (env vars or a local .env file), then re-run.")
        sys.exit(1)

    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=not args.headed)
        page = browser.new_page()

        login(page, username, password)
        patients = list_patients(page)
        if args.limit:
            patients = patients[: args.limit]

        print(f"Found {len(patients)} patients. Saving medication PDFs to {out_dir}/")
        saved, failed = 0, []
        for patient in patients:
            try:
                path = save_patient_medications_pdf(page, patient, out_dir)
                print(f"  saved {path.name}")
                saved += 1
            except Exception as exc:  # noqa: BLE001 - keep going, report failures at the end
                print(f"  FAILED for {patient.get('name', patient)}: {exc}")
                failed.append(patient)
            time.sleep(SCRAPE_DELAY_SECONDS)

        browser.close()

    print(f"\nDone. {saved} saved, {len(failed)} failed.")
    print(f"Next step: python scripts/bulk_review.py {out_dir} --out bulk_review.csv")


if __name__ == "__main__":
    main()
