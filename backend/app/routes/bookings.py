from datetime import datetime

from flask import Blueprint, jsonify, request
from flask_jwt_extended import get_jwt_identity, verify_jwt_in_request

from app import db
from app.models.booking import Booking
from app.models.chat_message import ChatMessage
from app.models.user import User
from app.models.vehicle import Vehicle

bookings_bp = Blueprint("bookings", __name__)

TRACKING_STAGES = ["Received", "Accepted", "Diagnosing", "Repairing", "Done", "Declined", "Cancelled"]


def _serialize_booking(booking):
    vehicle = booking.vehicle
    user = booking.user
    return {
        "id": booking.id,
        "user_id": booking.user_id,
        "user_name": user.name if user else None,
        "user_email": user.email if user else None,
        "vehicle_id": booking.vehicle_id,
        "vehicle": f"{vehicle.make} {vehicle.model}" if vehicle else None,
        "plate_number": vehicle.plate_number if vehicle else None,
        "service_type": booking.service_type,
        "date": booking.booking_date,
        "time": booking.booking_time,
        "garage": booking.garage,
        "status": booking.status,
        "estimated_cost": booking.estimated_cost,
        "issue_description": booking.issue_description,
        "customer_location": booking.customer_location,
        "eta_minutes": booking.eta_minutes,
        "created_at": booking.created_at.isoformat() if booking.created_at else None,
    }


def _serialize_message(message):
    return {
        "id": message.id,
        "booking_id": message.booking_id,
        "sender_role": message.sender_role,
        "author_name": message.author_name,
        "message": message.message,
        "created_at": message.created_at.isoformat() if message.created_at else None,
    }


@bookings_bp.route("", methods=["GET"])
def get_bookings():
    verify_jwt_in_request()
    user_id = str(get_jwt_identity())

    user = User.query.filter_by(id=user_id).first()
    if not user:
        return jsonify({"message": "User not found"}), 404

    query = Booking.query.order_by(Booking.created_at.desc())
    if (user.role or "user") != "mechanic":
        query = query.filter_by(user_id=user.id)
    else:
        if not (user.garage_name or "").strip():
            return jsonify({"message": "Mechanic garage is required"}), 400
        query = query.filter_by(garage=user.garage_name.strip())

    bookings = query.all()
    return jsonify([_serialize_booking(booking) for booking in bookings])


@bookings_bp.route("", methods=["POST"])
def create_booking():
    verify_jwt_in_request()
    user_id = str(get_jwt_identity())

    user = User.query.filter_by(id=user_id).first()
    if not user:
        return jsonify({"message": "User not found"}), 404
    if (user.role or "user") != "user":
        return jsonify({"message": "Only users can create bookings"}), 403

    data = request.get_json() or {}
    required_fields = ["vehicle_id", "service_type", "date", "time", "garage"]
    missing_fields = [field for field in required_fields if not str(data.get(field, "")).strip()]
    if missing_fields:
        return jsonify({"message": f"Missing fields: {', '.join(missing_fields)}"}), 400

    try:
        vehicle_id = int(data["vehicle_id"])
    except (TypeError, ValueError):
        return jsonify({"message": "vehicle_id must be a valid integer"}), 400

    vehicle = Vehicle.query.filter_by(id=vehicle_id, user_id=int(user.id)).first()
    if not vehicle:
        return jsonify({"message": "Vehicle not found"}), 404

    try:
        estimated_cost = float(data.get("estimated_cost", 0) or 0)
    except (TypeError, ValueError):
        return jsonify({"message": "estimated_cost must be a valid number"}), 400

    booking = Booking(
        user_id=user.id,
        vehicle_id=vehicle.id,
        service_type=str(data["service_type"]).strip(),
        booking_date=str(data["date"]).strip(),
        booking_time=str(data["time"]).strip(),
        garage=str(data["garage"]).strip(),
        status="Received",
        estimated_cost=estimated_cost,
        issue_description=str(data.get("issue_description", "")).strip() or None,
        customer_location=str(data.get("customer_location", "")).strip() or None,
    )
    db.session.add(booking)
    db.session.flush()

    welcome_message = ChatMessage(
        booking_id=booking.id,
        sender_role="mechanic",
        author_name="Mechanic",
        message=(
            f"Your {booking.service_type.lower()} booking for {vehicle.make} {vehicle.model} "
            f"has been received."
        ),
    )
    db.session.add(welcome_message)
    db.session.commit()

    return jsonify({
        "message": "Booking created",
        "booking": _serialize_booking(booking),
        "chat_message": _serialize_message(welcome_message),
    }), 201


@bookings_bp.route("/<int:booking_id>/status", methods=["PUT"])
def update_booking_status(booking_id):
    verify_jwt_in_request()
    user_id = str(get_jwt_identity())

    user = User.query.filter_by(id=user_id).first()
    if not user:
        return jsonify({"message": "User not found"}), 404
    if (user.role or "user") != "mechanic":
        return jsonify({"message": "Only mechanics can update booking status"}), 403
    if not (user.garage_name or "").strip():
        return jsonify({"message": "Mechanic garage is required"}), 400

    booking = Booking.query.filter_by(id=booking_id).first()
    if not booking:
        return jsonify({"message": "Booking not found"}), 404
    if booking.garage != user.garage_name.strip():
        return jsonify({"message": "Forbidden"}), 403

    data = request.get_json() or {}
    status = str(data.get("status", "")).strip()
    if status not in TRACKING_STAGES:
        return jsonify({"message": "Invalid booking status"}), 400
    eta_minutes = data.get("eta_minutes")
    if eta_minutes is not None and str(eta_minutes).strip() != "":
        try:
            booking.eta_minutes = int(eta_minutes)
        except (TypeError, ValueError):
            return jsonify({"message": "eta_minutes must be a valid integer"}), 400

    booking.status = status
    status_message = ChatMessage(
        booking_id=booking.id,
        sender_role="mechanic",
        author_name=user.name or "Mechanic",
        message=(
            f"Status update: your vehicle is now {status.lower()}."
            + (f" ETA is about {booking.eta_minutes} minutes." if booking.eta_minutes else "")
        ),
    )
    db.session.add(status_message)
    db.session.commit()

    return jsonify({
        "message": "Booking status updated",
        "booking": _serialize_booking(booking),
        "chat_message": _serialize_message(status_message),
    })


@bookings_bp.route("/<int:booking_id>/messages", methods=["GET", "POST"])
def manage_booking_messages(booking_id):
    verify_jwt_in_request()
    user_id = str(get_jwt_identity())

    user = User.query.filter_by(id=user_id).first()
    if not user:
        return jsonify({"message": "User not found"}), 404

    booking = Booking.query.filter_by(id=booking_id).first()
    if not booking:
        return jsonify({"message": "Booking not found"}), 404

    if (user.role or "user") != "mechanic" and str(booking.user_id) != str(user.id):
        return jsonify({"message": "Forbidden"}), 403
    if (user.role or "user") == "mechanic":
        if not (user.garage_name or "").strip():
            return jsonify({"message": "Mechanic garage is required"}), 400
        if booking.garage != user.garage_name.strip():
            return jsonify({"message": "Forbidden"}), 403

    if request.method == "GET":
        messages = ChatMessage.query.filter_by(booking_id=booking.id).order_by(ChatMessage.created_at.desc()).all()
        return jsonify([_serialize_message(message) for message in messages])

    data = request.get_json() or {}
    message_text = str(data.get("message", "")).strip()
    if not message_text:
        return jsonify({"message": "message is required"}), 400

    message = ChatMessage(
        booking_id=booking.id,
        sender_role=user.role or "user",
        author_name=user.name or ("Mechanic" if (user.role or "user") == "mechanic" else "User"),
        message=message_text,
    )
    db.session.add(message)
    db.session.commit()

    return jsonify({
        "message": "Chat message sent",
        "chat_message": _serialize_message(message),
    }), 201
