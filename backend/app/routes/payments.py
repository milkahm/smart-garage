from datetime import datetime

from flask import Blueprint, jsonify, request
from flask_jwt_extended import get_jwt_identity, verify_jwt_in_request

from app import db
from app.models.booking import Booking
from app.models.payment import Payment
from app.models.user import User

payments_bp = Blueprint("payments", __name__)


def _serialize_payment(payment):
    booking = payment.booking
    return {
        "id": payment.id,
        "booking_id": payment.booking_id,
        "service_type": booking.service_type if booking else None,
        "garage": booking.garage if booking else None,
        "amount": payment.amount,
        "method": payment.method,
        "status": payment.status,
        "receipt_number": payment.receipt_number,
        "paid_at": payment.paid_at.isoformat() if payment.paid_at else None,
    }


@payments_bp.route("", methods=["GET"])
def get_payments():
    verify_jwt_in_request()
    user_id = str(get_jwt_identity())

    user = User.query.filter_by(id=user_id).first()
    if not user:
        return jsonify({"message": "User not found"}), 404

    query = Payment.query.order_by(Payment.paid_at.desc())
    if (user.role or "user") != "mechanic":
        query = query.filter_by(user_id=user.id)

    payments = query.all()
    return jsonify([_serialize_payment(payment) for payment in payments])


@payments_bp.route("", methods=["POST"])
def create_payment():
    verify_jwt_in_request()
    user_id = str(get_jwt_identity())

    user = User.query.filter_by(id=user_id).first()
    if not user:
        return jsonify({"message": "User not found"}), 404
    if (user.role or "user") != "user":
        return jsonify({"message": "Only users can make payments"}), 403

    data = request.get_json() or {}
    booking_id_raw = data.get("booking_id")
    method = str(data.get("method", "")).strip()
    if not booking_id_raw or not method:
        return jsonify({"message": "booking_id and method are required"}), 400

    try:
        booking_id = int(booking_id_raw)
    except (TypeError, ValueError):
        return jsonify({"message": "booking_id must be a valid integer"}), 400

    booking = Booking.query.filter_by(id=booking_id, user_id=user.id).first()
    if not booking:
        return jsonify({"message": "Booking not found"}), 404

    existing_payment = Payment.query.filter_by(booking_id=booking.id, user_id=user.id, status="paid").first()
    if existing_payment:
        return jsonify({"message": "This booking has already been paid"}), 400

    amount = float(data.get("amount", booking.estimated_cost or 0) or 0)
    payment = Payment(
        booking_id=booking.id,
        user_id=user.id,
        method=method,
        amount=amount,
        status="paid",
        receipt_number=f"RCPT-{booking.id}-{int(datetime.utcnow().timestamp())}",
    )
    db.session.add(payment)
    db.session.commit()

    return jsonify({
        "message": "Payment completed",
        "payment": _serialize_payment(payment),
    }), 201
