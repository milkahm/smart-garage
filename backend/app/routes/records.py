from datetime import datetime

from flask import Blueprint, request, jsonify
from flask_jwt_extended import verify_jwt_in_request, get_jwt_identity

from app import db
from app.models.record import Record
from app.models.user import User
from app.models.vehicle import Vehicle

records_bp = Blueprint("records", __name__)


def _normalize_plate(value):
    return "".join(ch for ch in str(value).upper() if ch.isalnum())


@records_bp.route("/me", methods=["GET"])
def get_my_serviced_records():
    verify_jwt_in_request()
    user_id = str(get_jwt_identity())

    mechanic = User.query.filter_by(id=user_id).first()
    if not mechanic:
        return jsonify({"message": "User not found"}), 404
    if (mechanic.role or "user") != "mechanic":
        return jsonify({"message": "Only mechanics can access this endpoint"}), 403

    records = (
        db.session.query(Record, Vehicle)
        .join(Vehicle, Vehicle.id == Record.vehicle_id)
        .filter(Record.mechanic_id == mechanic.id)
        .order_by(Record.created_at.desc())
        .all()
    )

    return jsonify([
        {
            "id": record.id,
            "vehicle_id": vehicle.id,
            "vehicle": f"{vehicle.make} {vehicle.model} ({vehicle.year})",
            "plate_number": vehicle.plate_number,
            "customer_email": record.customer_email,
            "title": record.title,
            "description": record.description,
            "cost": record.cost,
            "created_at": record.created_at.isoformat() if record.created_at else None,
        }
        for record, vehicle in records
    ])


@records_bp.route("", methods=["POST"])
def create_service_record():
    verify_jwt_in_request()
    user_id = str(get_jwt_identity())

    mechanic = User.query.filter_by(id=user_id).first()
    if not mechanic:
        return jsonify({"message": "User not found"}), 404
    if (mechanic.role or "user") != "mechanic":
        return jsonify({"message": "Only mechanics can create service records"}), 403

    data = request.get_json() or {}
    if "title" not in data or not str(data["title"]).strip():
        return jsonify({"message": "title is required"}), 400
    vehicle = None
    vehicle_id_raw = data.get("vehicle_id")
    plate_number_raw = data.get("plate_number")
    customer_email = str(data.get("customer_email", "")).strip().lower()

    if vehicle_id_raw is not None and str(vehicle_id_raw).strip():
        try:
            vehicle_id = int(vehicle_id_raw)
        except (TypeError, ValueError):
            return jsonify({"message": "vehicle_id must be a valid integer"}), 400
        vehicle = Vehicle.query.filter_by(id=vehicle_id).first()
    elif plate_number_raw is not None and str(plate_number_raw).strip():
        plate_number = str(plate_number_raw).strip()
        vehicle = Vehicle.query.filter_by(plate_number=plate_number).first()
        if not vehicle:
            normalized_input = _normalize_plate(plate_number)
            candidates = Vehicle.query.all()
            vehicle = next(
                (candidate for candidate in candidates if _normalize_plate(candidate.plate_number) == normalized_input),
                None
            )
    else:
        return jsonify({"message": "vehicle_id or plate_number is required"}), 400

    if not customer_email and plate_number_raw is not None and str(plate_number_raw).strip():
        normalized_plate = _normalize_plate(str(plate_number_raw).strip())
        previous_records = (
            db.session.query(Record, Vehicle)
            .join(Vehicle, Vehicle.id == Record.vehicle_id)
            .filter(Record.mechanic_id == mechanic.id)
            .order_by(Record.created_at.desc())
            .all()
        )
        previous_match = next(
            (
                previous_record.customer_email
                for previous_record, previous_vehicle in previous_records
                if previous_record.customer_email
                and _normalize_plate(previous_vehicle.plate_number) == normalized_plate
            ),
            "",
        )
        customer_email = previous_match.strip().lower()

    if not customer_email:
        return jsonify({"message": "customer_email is required for a new customer"}), 400

    if "@" not in customer_email or "." not in customer_email.split("@")[-1]:
        return jsonify({"message": "customer_email must be a valid email address"}), 400

    if not vehicle:
        owner_user_id = None
        customer = User.query.filter_by(email=customer_email).first()
        if customer and (customer.role or "user") == "user":
            owner_user_id = customer.id

        if owner_user_id is None:
            owner_user_id = mechanic.id

        try:
            owner_user_id_int = int(owner_user_id)
        except (TypeError, ValueError):
            return jsonify({"message": "Invalid owner user id"}), 400

        make = str(data.get("make", "Unknown")).strip() or "Unknown"
        model = str(data.get("model", "Vehicle")).strip() or "Vehicle"
        year_raw = data.get("year")
        try:
            year = int(year_raw) if year_raw is not None and str(year_raw).strip() else datetime.utcnow().year
        except (TypeError, ValueError):
            year = datetime.utcnow().year

        vehicle = Vehicle(
            user_id=owner_user_id_int,
            make=make,
            model=model,
            year=year,
            plate_number=(plate_number_raw.strip() if isinstance(plate_number_raw, str) else str(plate_number_raw)).upper(),
            image_url=None,
        )
        db.session.add(vehicle)
        db.session.flush()

    try:
        cost = float(data["cost"]) if data.get("cost") is not None and str(data.get("cost")).strip() else None
    except (TypeError, ValueError):
        return jsonify({"message": "Cost must be a valid number"}), 400

    record = Record(
        vehicle_id=vehicle.id,
        mechanic_id=mechanic.id,
        title=str(data["title"]).strip(),
        description=str(data.get("description", "")).strip() or None,
        customer_email=customer_email,
        cost=cost,
    )
    db.session.add(record)
    db.session.commit()

    return jsonify({
        "message": "Service record created",
        "record": {
            "id": record.id,
            "vehicle_id": record.vehicle_id,
            "mechanic_id": record.mechanic_id,
            "title": record.title,
            "description": record.description,
            "customer_email": record.customer_email,
            "cost": record.cost,
            "created_at": record.created_at.isoformat() if record.created_at else None,
        }
    }), 201


@records_bp.route("/<int:record_id>", methods=["PUT"])
def update_service_record(record_id):
    verify_jwt_in_request()
    user_id = str(get_jwt_identity())

    mechanic = User.query.filter_by(id=user_id).first()
    if not mechanic:
        return jsonify({"message": "User not found"}), 404
    if (mechanic.role or "user") != "mechanic":
        return jsonify({"message": "Only mechanics can update service records"}), 403

    record = Record.query.filter_by(id=record_id, mechanic_id=mechanic.id).first()
    if not record:
        return jsonify({"message": "Service record not found"}), 404

    data = request.get_json() or {}

    title = str(data.get("title", record.title)).strip()
    if not title:
        return jsonify({"message": "title is required"}), 400

    customer_email = str(data.get("customer_email", record.customer_email or "")).strip().lower()
    if not customer_email:
        return jsonify({"message": "customer_email is required"}), 400
    if "@" not in customer_email or "." not in customer_email.split("@")[-1]:
        return jsonify({"message": "customer_email must be a valid email address"}), 400

    plate_number = str(data.get("plate_number", record.vehicle.plate_number)).strip()
    if not plate_number:
        return jsonify({"message": "plate_number is required"}), 400

    try:
        cost = float(data["cost"]) if data.get("cost") is not None and str(data.get("cost")).strip() else None
    except (TypeError, ValueError):
        return jsonify({"message": "Cost must be a valid number"}), 400

    record.title = title
    record.description = str(data.get("description", record.description or "")).strip() or None
    record.customer_email = customer_email
    record.cost = cost
    record.vehicle.plate_number = plate_number

    db.session.commit()

    return jsonify({
        "message": "Service record updated",
        "record": {
            "id": record.id,
            "vehicle_id": record.vehicle_id,
            "vehicle": f"{record.vehicle.make} {record.vehicle.model} ({record.vehicle.year})",
            "plate_number": record.vehicle.plate_number,
            "customer_email": record.customer_email,
            "title": record.title,
            "description": record.description,
            "cost": record.cost,
            "created_at": record.created_at.isoformat() if record.created_at else None,
        }
    }), 200
