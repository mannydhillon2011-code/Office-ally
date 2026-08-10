from datetime import date, datetime, timedelta

from flask import (
    Blueprint,
    Response,
    flash,
    redirect,
    render_template,
    request,
    url_for,
)

from . import db
from .importers.csv_importer import OUR_FIELDS as CSV_FIELDS
from .importers.csv_importer import parse_csv
from .importers.pdf_importer import parse_pdf
from .models import MedicationEntry, Patient
from .reports.pdf_generator import generate_all_patients_weekly_pdf, generate_patient_weekly_pdf

bp = Blueprint("main", __name__)

FORM_FIELDS = CSV_FIELDS  # medication_name, dose, frequency, route, time_of_day, prescriber, notes


def parse_date(value: str, default=None):
    if not value:
        return default
    try:
        return datetime.strptime(value, "%Y-%m-%d").date()
    except ValueError:
        return default


def week_start_for(d: date) -> date:
    """Monday of the week containing d."""
    return d - timedelta(days=d.weekday())


def entries_by_date_for(patient_id: int, week_start: date):
    week_end = week_start + timedelta(days=6)
    entries = (
        MedicationEntry.query.filter(
            MedicationEntry.patient_id == patient_id,
            MedicationEntry.entry_date >= week_start,
            MedicationEntry.entry_date <= week_end,
        )
        .order_by(MedicationEntry.entry_date, MedicationEntry.medication_name)
        .all()
    )
    grouped = {}
    for entry in entries:
        grouped.setdefault(entry.entry_date, []).append(entry)
    return grouped


@bp.route("/")
def index():
    patients = Patient.query.order_by(Patient.last_name, Patient.first_name).all()
    return render_template("index.html", patients=patients)


@bp.route("/patients/new", methods=["GET", "POST"])
def new_patient():
    if request.method == "POST":
        first_name = request.form.get("first_name", "").strip()
        last_name = request.form.get("last_name", "").strip()
        mrn = request.form.get("mrn", "").strip() or None
        dob_raw = request.form.get("dob", "").strip()

        if not first_name or not last_name:
            flash("First and last name are required.", "error")
            return render_template("patient_form.html")

        patient = Patient(
            first_name=first_name,
            last_name=last_name,
            mrn=mrn,
            dob=parse_date(dob_raw),
        )
        db.session.add(patient)
        db.session.commit()
        flash(f"Added patient {patient.full_name}.", "success")
        return redirect(url_for("main.patient_detail", patient_id=patient.id))

    return render_template("patient_form.html")


@bp.route("/patients/<int:patient_id>")
def patient_detail(patient_id):
    patient = Patient.query.get_or_404(patient_id)
    today = date.today()
    week_start = week_start_for(parse_date(request.args.get("week_start"), today))
    grouped = entries_by_date_for(patient_id, week_start)
    week_days = [
        (week_start + timedelta(days=i), (week_start + timedelta(days=i)).strftime("%a %m/%d"))
        for i in range(7)
    ]
    return render_template(
        "patient_detail.html",
        patient=patient,
        week_start=week_start,
        prev_week=week_start - timedelta(days=7),
        next_week=week_start + timedelta(days=7),
        entries_by_date=grouped,
        week_days=week_days,
        fields=FORM_FIELDS,
    )


@bp.route("/patients/<int:patient_id>/medications/new", methods=["GET", "POST"])
def new_medication(patient_id):
    patient = Patient.query.get_or_404(patient_id)
    if request.method == "POST":
        entry_date = parse_date(request.form.get("entry_date"), date.today())
        medication_name = request.form.get("medication_name", "").strip()
        if not medication_name:
            flash("Medication name is required.", "error")
            return render_template("medication_form.html", patient=patient, today=date.today())

        entry = MedicationEntry(
            patient_id=patient.id,
            entry_date=entry_date,
            medication_name=medication_name,
            dose=request.form.get("dose", "").strip(),
            frequency=request.form.get("frequency", "").strip(),
            route=request.form.get("route", "").strip(),
            time_of_day=request.form.get("time_of_day", "").strip(),
            prescriber=request.form.get("prescriber", "").strip(),
            notes=request.form.get("notes", "").strip(),
            source="manual",
        )
        db.session.add(entry)
        db.session.commit()
        flash(f"Added {entry.medication_name} for {patient.full_name}.", "success")
        return redirect(url_for("main.patient_detail", patient_id=patient.id, week_start=entry_date.isoformat()))

    return render_template("medication_form.html", patient=patient, today=date.today())


@bp.route("/patients/<int:patient_id>/medications/<int:entry_id>/delete", methods=["POST"])
def delete_medication(patient_id, entry_id):
    entry = MedicationEntry.query.filter_by(id=entry_id, patient_id=patient_id).first_or_404()
    db.session.delete(entry)
    db.session.commit()
    flash("Entry deleted.", "success")
    return redirect(url_for("main.patient_detail", patient_id=patient_id))


# ---------------------------------------------------------------------------
# Import: CSV / PDF export from Office Ally -> preview/edit -> confirm & save
# ---------------------------------------------------------------------------

@bp.route("/import", methods=["GET"])
def import_select():
    patients = Patient.query.order_by(Patient.last_name, Patient.first_name).all()
    return render_template("import_select.html", patients=patients, today=date.today())


@bp.route("/import/csv", methods=["POST"])
def import_csv():
    return _handle_import(source="csv_import")


@bp.route("/import/pdf", methods=["POST"])
def import_pdf():
    return _handle_import(source="pdf_import")


def _handle_import(source: str):
    patient_id = request.form.get("patient_id", type=int)
    entry_date = parse_date(request.form.get("entry_date"), date.today())
    upload = request.files.get("file")

    patient = Patient.query.get_or_404(patient_id) if patient_id else None
    if not patient or not upload or upload.filename == "":
        flash("Please choose a patient and a file to upload.", "error")
        return redirect(url_for("main.import_select"))

    file_bytes = upload.read()
    mode = "manual"
    raw_blocks = None
    try:
        if source == "csv_import":
            rows, headers, mapping = parse_csv(file_bytes)
            mode = "table"
        else:
            rows, mode, raw_blocks = parse_pdf(file_bytes)
    except Exception as exc:  # noqa: BLE001 - surface parse errors to the user
        flash(f"Could not read that file: {exc}", "error")
        return redirect(url_for("main.import_select"))

    if not rows:
        flash("No medication rows were found in that file. Try the other import type, or enter manually.", "error")
        return redirect(url_for("main.import_select"))

    return render_template(
        "import_preview.html",
        patient=patient,
        entry_date=entry_date,
        rows=rows,
        raw_blocks=raw_blocks,
        fields=FORM_FIELDS,
        source=source,
        mode=mode,
    )


@bp.route("/import/confirm", methods=["POST"])
def import_confirm():
    patient_id = request.form.get("patient_id", type=int)
    entry_date = parse_date(request.form.get("entry_date"), date.today())
    source = request.form.get("source", "manual")
    patient = Patient.query.get_or_404(patient_id)

    row_count = request.form.get("row_count", type=int) or 0
    saved = 0
    for i in range(row_count):
        if request.form.get(f"skip-{i}"):
            continue
        medication_name = request.form.get(f"medication_name-{i}", "").strip()
        if not medication_name:
            continue
        entry = MedicationEntry(
            patient_id=patient.id,
            entry_date=entry_date,
            medication_name=medication_name,
            dose=request.form.get(f"dose-{i}", "").strip(),
            frequency=request.form.get(f"frequency-{i}", "").strip(),
            route=request.form.get(f"route-{i}", "").strip(),
            time_of_day=request.form.get(f"time_of_day-{i}", "").strip(),
            prescriber=request.form.get(f"prescriber-{i}", "").strip(),
            notes=request.form.get(f"notes-{i}", "").strip(),
            source=source,
        )
        db.session.add(entry)
        saved += 1

    db.session.commit()
    flash(f"Imported {saved} medication entries for {patient.full_name}.", "success")
    return redirect(url_for("main.patient_detail", patient_id=patient.id, week_start=entry_date.isoformat()))


# ---------------------------------------------------------------------------
# Reports
# ---------------------------------------------------------------------------

@bp.route("/reports")
def reports_home():
    patients = Patient.query.order_by(Patient.last_name, Patient.first_name).all()
    today = date.today()
    return render_template("reports.html", patients=patients, week_start=week_start_for(today))


@bp.route("/reports/patient/<int:patient_id>/weekly")
def patient_weekly_report(patient_id):
    patient = Patient.query.get_or_404(patient_id)
    week_start = week_start_for(parse_date(request.args.get("week_start"), date.today()))
    grouped = entries_by_date_for(patient_id, week_start)

    pdf_bytes = generate_patient_weekly_pdf(patient, grouped, week_start)
    filename = f"{patient.last_name}_{patient.first_name}_week_{week_start.isoformat()}.pdf"
    return Response(
        pdf_bytes,
        mimetype="application/pdf",
        headers={"Content-Disposition": f"attachment; filename={filename}"},
    )


@bp.route("/reports/all/weekly")
def all_patients_weekly_report(patient_id=None):
    week_start = week_start_for(parse_date(request.args.get("week_start"), date.today()))
    patients = Patient.query.order_by(Patient.last_name, Patient.first_name).all()

    patients_with_entries = [(p, entries_by_date_for(p.id, week_start)) for p in patients]

    pdf_bytes = generate_all_patients_weekly_pdf(patients_with_entries, week_start)
    filename = f"all_patients_week_{week_start.isoformat()}.pdf"
    return Response(
        pdf_bytes,
        mimetype="application/pdf",
        headers={"Content-Disposition": f"attachment; filename={filename}"},
    )
