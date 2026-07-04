from app import db
from datetime import datetime

class Record(db.Model):
    __tablename__ = "records"

    id = db.Column(db.Integer, primary_key=True)

    vehicle_id = db.Column(
        db.Integer,
        db.ForeignKey("vehicle.id"),
        nullable=False
    )
    mechanic_id = db.Column(
        db.String(128),
        db.ForeignKey("user.id"),
        nullable=True
    )

    title = db.Column(db.String(100), nullable=False)
    description = db.Column(db.Text, nullable=True)
    customer_email = db.Column(db.String(120), nullable=True)

    cost = db.Column(db.Float, nullable=True)

    created_at = db.Column(
        db.DateTime,
        default=datetime.utcnow
    )

    # relationship (optional but recommended)
    vehicle = db.relationship(
        "Vehicle",
        backref=db.backref("records", lazy=True)
    )
    mechanic = db.relationship(
        "User",
        backref=db.backref("serviced_records", lazy=True),
        foreign_keys=[mechanic_id]
    )
