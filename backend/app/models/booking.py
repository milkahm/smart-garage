from datetime import datetime

from app import db


class Booking(db.Model):
    __tablename__ = "bookings"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.String(128), db.ForeignKey("user.id"), nullable=False)
    vehicle_id = db.Column(db.Integer, db.ForeignKey("vehicle.id"), nullable=False)
    service_type = db.Column(db.String(80), nullable=False)
    booking_date = db.Column(db.String(32), nullable=False)
    booking_time = db.Column(db.String(32), nullable=False)
    garage = db.Column(db.String(120), nullable=False)
    status = db.Column(db.String(32), nullable=False, default="Received")
    estimated_cost = db.Column(db.Float, nullable=False, default=0)
    issue_description = db.Column(db.Text, nullable=True)
    customer_location = db.Column(db.String(200), nullable=True)
    eta_minutes = db.Column(db.Integer, nullable=True)
    created_at = db.Column(db.DateTime, default=datetime.utcnow, nullable=False)

    user = db.relationship("User", backref=db.backref("bookings", lazy=True))
    vehicle = db.relationship("Vehicle", backref=db.backref("bookings", lazy=True))
