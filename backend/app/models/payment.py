from datetime import datetime

from app import db


class Payment(db.Model):
    __tablename__ = "payments"

    id = db.Column(db.Integer, primary_key=True)
    booking_id = db.Column(db.Integer, db.ForeignKey("bookings.id"), nullable=False)
    user_id = db.Column(db.String(128), db.ForeignKey("user.id"), nullable=False)
    method = db.Column(db.String(80), nullable=False)
    amount = db.Column(db.Float, nullable=False)
    status = db.Column(db.String(32), nullable=False, default="paid")
    receipt_number = db.Column(db.String(64), nullable=False, unique=True)
    paid_at = db.Column(db.DateTime, default=datetime.utcnow, nullable=False)

    booking = db.relationship("Booking", backref=db.backref("payments", lazy=True, order_by="Payment.paid_at.desc()"))
    user = db.relationship("User", backref=db.backref("payments", lazy=True))
