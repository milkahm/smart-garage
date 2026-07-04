from flask import Blueprint, jsonify
from flask_jwt_extended import get_jwt_identity, verify_jwt_in_request

from app import db
from app.models.reminder import Reminder
from app.models.user import User
from app.models.vehicle import Vehicle
from app.services.reminders import generate_monthly_reminders_for_mechanic

reminders_bp = Blueprint("reminders", __name__)


@reminders_bp.route("/me", methods=["GET"])
def get_my_reminders():
    verify_jwt_in_request()
    user_id = str(get_jwt_identity())

    reminders = (
        db.session.query(Reminder, Vehicle, User)
        .join(Vehicle, Vehicle.id == Reminder.vehicle_id)
        .join(User, User.id == Reminder.mechanic_id)
        .filter(Reminder.user_id == user_id)
        .order_by(Reminder.sent_at.desc())
        .all()
    )

    return jsonify([
        {
            "id": reminder.id,
            "message": reminder.message,
            "sent_at": reminder.sent_at.isoformat() if reminder.sent_at else None,
            "customer_email": reminder.customer_email,
            "delivery_status": reminder.delivery_status,
            "delivery_error": reminder.delivery_error,
            "vehicle": f"{vehicle.make} {vehicle.model} ({vehicle.year})",
            "plate_number": vehicle.plate_number,
            "mechanic_email": mechanic.email,
        }
        for reminder, vehicle, mechanic in reminders
    ])


@reminders_bp.route("/generate-monthly", methods=["POST"])
def generate_monthly_reminders():
    verify_jwt_in_request()
    mechanic_id = str(get_jwt_identity())

    mechanic = User.query.filter_by(id=mechanic_id).first()
    if not mechanic:
        return jsonify({"message": "User not found"}), 404
    if (mechanic.role or "user") != "mechanic":
        return jsonify({"message": "Only mechanics can generate reminders"}), 403

    result = generate_monthly_reminders_for_mechanic(mechanic.id)
    return jsonify(result)
