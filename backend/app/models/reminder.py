from datetime import datetime

from app import db


class Reminder(db.Model):
    __tablename__ = "reminders"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.String(128), db.ForeignKey("user.id"), nullable=False)
    mechanic_id = db.Column(db.String(128), db.ForeignKey("user.id"), nullable=False)
    vehicle_id = db.Column(db.Integer, db.ForeignKey("vehicle.id"), nullable=False)
    customer_email = db.Column(db.String(120), nullable=True)
    message = db.Column(db.Text, nullable=False)
    delivery_status = db.Column(db.String(32), nullable=False, default="pending")
    delivery_error = db.Column(db.Text, nullable=True)
    sent_at = db.Column(db.DateTime, default=datetime.utcnow, nullable=False)
