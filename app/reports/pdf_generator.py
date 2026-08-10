import io
from datetime import timedelta
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import (
    PageBreak,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

styles = getSampleStyleSheet()

# Table cells hold Paragraphs, not raw strings -- ReportLab's Table does NOT
# wrap plain strings, it just overflows them into neighboring cells.
CELL_STYLE = ParagraphStyle("cell", fontSize=8, leading=10, wordWrap="CJK")
HEADER_CELL_STYLE = ParagraphStyle("header_cell", fontSize=8, leading=10, textColor=colors.white, fontName="Helvetica-Bold")

TABLE_HEADER = ["Day", "Medication", "Dose", "Frequency", "Route", "Time", "Notes"]

TABLE_STYLE = TableStyle(
    [
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#2c3e50")),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, -1), 8),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f2f2f2")]),
    ]
)


def week_dates(week_start):
    return [week_start + timedelta(days=i) for i in range(7)]


def _cell(text, style=CELL_STYLE):
    return Paragraph(escape(str(text)), style)


def _entries_table(entries_by_date, week_start):
    data = [[_cell(h, HEADER_CELL_STYLE) for h in TABLE_HEADER]]
    for day in week_dates(week_start):
        day_entries = entries_by_date.get(day, [])
        if not day_entries:
            data.append([_cell(day.strftime("%a %m/%d")), _cell("-"), _cell(""), _cell(""), _cell(""), _cell(""), _cell("")])
            continue
        for i, entry in enumerate(day_entries):
            label = day.strftime("%a %m/%d") if i == 0 else ""
            data.append(
                [
                    _cell(label),
                    _cell(entry.medication_name),
                    _cell(entry.dose or ""),
                    _cell(entry.frequency or ""),
                    _cell(entry.route or ""),
                    _cell(entry.time_of_day or ""),
                    _cell(entry.notes or ""),
                ]
            )
    table = Table(data, colWidths=[0.7 * inch, 1.5 * inch, 0.8 * inch, 1.3 * inch, 0.7 * inch, 0.7 * inch, 1.7 * inch], repeatRows=1)
    table.setStyle(TABLE_STYLE)
    return table


def generate_patient_weekly_pdf(patient, entries_by_date, week_start) -> bytes:
    """entries_by_date: dict[date] -> list[MedicationEntry] for the given patient."""
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer, pagesize=letter, title=f"Weekly Medications - {patient.full_name}",
        leftMargin=0.5 * inch, rightMargin=0.5 * inch, topMargin=0.6 * inch, bottomMargin=0.5 * inch,
    )

    week_end = week_start + timedelta(days=6)
    elements = [
        Paragraph(f"Weekly Medication List &mdash; {patient.full_name}", styles["Title"]),
        Paragraph(
            f"Week of {week_start.strftime('%B %d, %Y')} to {week_end.strftime('%B %d, %Y')}"
            + (f" &nbsp;|&nbsp; MRN: {patient.mrn}" if patient.mrn else ""),
            styles["Normal"],
        ),
        Spacer(1, 0.25 * inch),
        _entries_table(entries_by_date, week_start),
    ]

    doc.build(elements)
    return buffer.getvalue()


def generate_all_patients_weekly_pdf(patients_with_entries, week_start) -> bytes:
    """patients_with_entries: list[(Patient, entries_by_date dict)]."""
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer, pagesize=letter, title="Weekly Medication List - All Patients",
        leftMargin=0.5 * inch, rightMargin=0.5 * inch, topMargin=0.6 * inch, bottomMargin=0.5 * inch,
    )

    week_end = week_start + timedelta(days=6)
    elements = [
        Paragraph("Weekly Medication List &mdash; All Patients", styles["Title"]),
        Paragraph(
            f"Week of {week_start.strftime('%B %d, %Y')} to {week_end.strftime('%B %d, %Y')}",
            styles["Normal"],
        ),
        Spacer(1, 0.25 * inch),
    ]

    for i, (patient, entries_by_date) in enumerate(patients_with_entries):
        if i > 0:
            elements.append(PageBreak())
        header = f"{patient.full_name}" + (f" &nbsp;|&nbsp; MRN: {patient.mrn}" if patient.mrn else "")
        elements.append(Paragraph(header, styles["Heading2"]))
        elements.append(Spacer(1, 0.1 * inch))
        elements.append(_entries_table(entries_by_date, week_start))
        elements.append(Spacer(1, 0.2 * inch))

    doc.build(elements)
    return buffer.getvalue()
