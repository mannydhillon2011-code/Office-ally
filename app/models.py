from datetime import datetime

from . import db


class Patient(db.Model):
    __tablename__ = "patients"

    id = db.Column(db.Integer, primary_key=True)
    first_name = db.Column(db.String(100), nullable=False)
    last_name = db.Column(db.String(100), nullable=False)
    mrn = db.Column(db.String(50), unique=True, nullable=True)  # medical record number, optional
    dob = db.Column(db.Date, nullable=True)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    medications = db.relationship(
        "MedicationEntry", backref="patient", lazy=True, cascade="all, delete-orphan"
    )

    @property
    def full_name(self):
        return f"{self.first_name} {self.last_name}"


class MedicationEntry(db.Model):
    __tablename__ = "medication_entries"

    id = db.Column(db.Integer, primary_key=True)
    patient_id = db.Column(db.Integer, db.ForeignKey("patients.id"), nullable=False)
    entry_date = db.Column(db.Date, nullable=False)

    medication_name = db.Column(db.String(200), nullable=False)
    dose = db.Column(db.String(100), nullable=True)
    frequency = db.Column(db.String(100), nullable=True)
    route = db.Column(db.String(50), nullable=True)
    time_of_day = db.Column(db.String(50), nullable=True)
    prescriber = db.Column(db.String(150), nullable=True)
    notes = db.Column(db.String(500), nullable=True)

    source = db.Column(db.String(20), default="manual")  # manual, csv_import, pdf_import
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
