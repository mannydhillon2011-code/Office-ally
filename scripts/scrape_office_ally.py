"""Log into Office Ally once by hand, then automatically save every patient's
Medications screen as a PDF -- so the whole panel can be pulled without
opening each chart one at a time.

WHAT'S REAL VS. WHAT'S STILL A GUESS
--------------------------------------
Confirmed from real screenshots of this practice's Office Ally account:
  - Patient list page:
    https://pm.officeally.com/emr/PatientCharts/ManagePatients.aspx?Tab=C
    Has a "Show All" control and a table with Patient ID, Last Name,
    First Name, DOB, Status columns.
  - Per-patient Medications page, reachable directly by URL once you have a
    Patient ID (no clicking through the chart needed):
    https://pm.officeally.com/emr/PatientCharts/PatientChart_Medications.aspx
    ?PageAction=Medications&Tab=C&PID=<patient id>

(See PATIENT_LIST_URL / MEDICATIONS_URL_TEMPLATE below for the values this
script actually uses.)

NOT yet confirmed (this script has never been run against the real site):
  - The exact table markup on the patient list page -- ASP.NET grids
    generally render as a plain HTML <table>, and PATIENT_ROW_SELECTOR
    below is written to work against that in general, but it has not been
    verified against this specific page's HTML. If patient scraping comes
    back empty or wrong, that selector is the first thing to check (open
    the patient list, right-click a row -> Inspect, compare against
    PATIENT_ROW_SELECTOR).
  - Whether the list is paginated beyond what "Show All" surfaces.
  - The exact button text/selector for "Show All" (using text matching,
    which is usually robust, but verify).

LOGIN: DONE BY HAND, ON PURPOSE
----------------------------------
This script does NOT type your username or password anywhere. It opens a
real, visible browser window, navigates to the login page, and then WAITS
for you to log in yourself -- normal typing, normal 2FA/CAPTCHA if your
account has it -- before continuing. This sidesteps guessing login field
selectors on a live account entirely, and means no credentials are ever
read, stored, or handled by this script or its config. When you're logged
in and can see the normal Office Ally desktop, come back to the terminal
and press Enter.

SCOPE: THIS PULLS THE WHOLE PRACTICE'S PATIENT LIST
------------------------------------------------------
The patient list's "Show All" is practice-wide (all of Prime Medical), not
filtered to one provider. If you only want a subset, use --last-names-file
(one last name per line) to restrict which rows get scraped, or add a
provider filter on the Office Ally search form yourself before running
--headed and confirming the list looks right.

RATE LIMITING / TERMS OF SERVICE
-----------------------------------
Automated/bot access may be against Office Ally's Terms of Service -- check
your agreement before running this at scale. This script waits
SCRAPE_DELAY_SECONDS between patients specifically to avoid hammering their
servers; do not remove that. It's also worth asking Office Ally support
whether a bulk/API export already exists for the Medications tab -- that
would be faster and far more reliable than screen-scraping.

USAGE
-----
    python scripts/scrape_office_ally.py --out-dir ./scraped_pdfs --limit 5

Start with --limit 5 the first time and watch it run before pointing it at
the full patient list. The browser window is always visible (manual login
needs it), so you can watch every step either way.
"""
import argparse
import re
import sys
import time
from pathlib import Path

try:
    from playwright.sync_api import sync_playwright
except ImportError:
    print("Playwright isn't installed. Run: pip install playwright && playwright install chromium")
    sys.exit(1)

OFFICE_ALLY_LOGIN_URL = "https://pm.officeally.com/"
PATIENT_LIST_URL = "https://pm.officeally.com/emr/PatientCharts/ManagePatients.aspx?Tab=C"
MEDICATIONS_URL_TEMPLATE = (
    "https://pm.officeally.com/emr/PatientCharts/PatientChart_Medications.aspx"
    "?PageAction=Medications&Tab=C&PID={pid}"
)

# NOT YET VERIFIED against real HTML -- see module docstring.
PATIENT_ROW_SELECTOR = "table tr"
PATIENT_ID_RE = re.compile(r"^\d{6,10}$")  # patient IDs seen so far are 6-9 digits

SCRAPE_DELAY_SECONDS = 2.0  # be polite; do not remove


def wait_for_manual_login(page) -> None:
    page.goto(OFFICE_ALLY_LOGIN_URL)
    print("\nA browser window is open to the Office Ally login page.")
    print("Log in by hand (including 2FA/CAPTCHA if prompted).")
    input("Once you can see the normal Office Ally desktop, press Enter here to continue...")


def list_patients(page, last_names_filter=None) -> list[dict]:
    """Return [{"id": ..., "last_name": ..., "first_name": ...}, ...] by
    reading the patient list table. See module docstring for what's
    unverified here.
    """
    page.goto(PATIENT_LIST_URL)

    # "Show All" button text confirmed visible on the page; exact selector
    # not yet verified -- this text-based locator is the most robust bet
    # without inspecting the real markup.
    try:
        page.get_by_text("Show All", exact=False).first.click()
        page.wait_for_load_state("networkidle")
    except Exception as exc:  # noqa: BLE001
        print(f"Couldn't click 'Show All' automatically ({exc}); continuing with whatever rows are already visible.")

    patients = []
    rows = page.locator(PATIENT_ROW_SELECTOR).all()
    for row in rows:
        cells = [c.strip() for c in row.locator("td").all_inner_texts()]
        if not cells:
            continue
        # Expected columns, left to right: Patient ID, Last Name, First Name, MI, DOB, ...
        id_idx = next((i for i, c in enumerate(cells) if PATIENT_ID_RE.match(c)), None)
        if id_idx is None or id_idx + 2 >= len(cells):
            continue  # not a data row (likely the header row)

        patient_id, last_name, first_name = cells[id_idx], cells[id_idx + 1], cells[id_idx + 2]
        if last_names_filter and last_name.lower() not in last_names_filter:
            continue
        patients.append({"id": patient_id, "last_name": last_name, "first_name": first_name})

    # De-dupe in case "Show All" plus the initial page load both populated rows.
    seen, unique_patients = set(), []
    for p in patients:
        if p["id"] not in seen:
            seen.add(p["id"])
            unique_patients.append(p)
    return unique_patients


def save_patient_medications_pdf(page, patient: dict, out_dir: Path) -> Path:
    url = MEDICATIONS_URL_TEMPLATE.format(pid=patient["id"])
    page.goto(url)
    page.wait_for_load_state("networkidle")

    safe_name = f"{patient['last_name']}_{patient['first_name']}_{patient['id']}".replace(" ", "_")
    out_path = out_dir / f"{safe_name}.pdf"
    page.pdf(path=str(out_path), format="Letter", print_background=True)
    return out_path


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--out-dir", default="./scraped_pdfs", help="Where to save per-patient PDFs")
    parser.add_argument("--limit", type=int, default=None, help="Only process the first N patients (test with this first!)")
    parser.add_argument("--last-names-file", default=None, help="Optional: text file, one last name per line, to restrict which patients get scraped")
    args = parser.parse_args()

    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    last_names_filter = None
    if args.last_names_file:
        last_names_filter = {
            line.strip().lower() for line in Path(args.last_names_file).read_text().splitlines() if line.strip()
        }

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=False)  # always headed -- manual login needs a visible window
        page = browser.new_page()

        wait_for_manual_login(page)

        print("Reading patient list...")
        patients = list_patients(page, last_names_filter)
        print(f"Found {len(patients)} patients.")
        if not patients:
            print("No patients found -- PATIENT_ROW_SELECTOR likely needs adjusting (see module docstring).")
            browser.close()
            sys.exit(1)

        if args.limit:
            patients = patients[: args.limit]

        print(f"Saving medication PDFs for {len(patients)} patients to {out_dir}/")
        saved, failed = 0, []
        for patient in patients:
            label = f"{patient['last_name']}, {patient['first_name']} ({patient['id']})"
            try:
                path = save_patient_medications_pdf(page, patient, out_dir)
                print(f"  saved {path.name}")
                saved += 1
            except Exception as exc:  # noqa: BLE001 - keep going, report failures at the end
                print(f"  FAILED for {label}: {exc}")
                failed.append(patient)
            time.sleep(SCRAPE_DELAY_SECONDS)

        browser.close()

    print(f"\nDone. {saved} saved, {len(failed)} failed.")
    if failed:
        print("Failed patients:", ", ".join(f"{p['last_name']}, {p['first_name']}" for p in failed))
    print(f"Next step: python scripts/bulk_review.py {out_dir} --out bulk_review.csv")


if __name__ == "__main__":
    main()
