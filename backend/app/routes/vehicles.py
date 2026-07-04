from flask import Blueprint, request, jsonify
from flask_jwt_extended import verify_jwt_in_request, get_jwt_identity
from app.models.vehicle import Vehicle
from app.models.record import Record
from app.models.user import User
from app import db

vehicle_bp = Blueprint("vehicles", __name__)

@vehicle_bp.route("", methods=["POST"])
def add_vehicle():
    verify_jwt_in_request()
    user_id = str(get_jwt_identity())

    data = request.get_json() or {}
    required = ["make", "model", "year", "plate_number"]

    if not all(field in data and str(data[field]).strip() for field in required):
        return jsonify({"message": "Missing fields"}), 400

    user = User.query.filter_by(id=user_id).first()
    if not user:
        return jsonify({"message": "User not found"}), 401

    try:
        year = int(data["year"])
    except (TypeError, ValueError):
        return jsonify({"message": "Year must be a number"}), 400
    
    image_url = data.get("image_url")
    if image_url is not None:
        image_url = str(image_url).strip() or None

    vehicle = Vehicle(
        user_id=user.id,
        make=str(data["make"]).strip(),
        model=str(data["model"]).strip(),
        year=year,
        plate_number=str(data["plate_number"]).strip(),
        image_url=image_url,
    )

    db.session.add(vehicle)
    db.session.commit()

    return jsonify({
        "message": "Vehicle added",
        "vehicle": {
            "id": vehicle.id,
            "make": vehicle.make,
            "model": vehicle.model,
            "year": vehicle.year,
            "plate_number": vehicle.plate_number,
            "image_url": vehicle.image_url,
        }
    }), 201


@vehicle_bp.route("", methods=["GET", "OPTIONS"])
def get_vehicles():
    if request.method == "OPTIONS":
        return "", 200

    verify_jwt_in_request()
    user_id = str(get_jwt_identity())
    try:
        user_id_int = int(user_id)
    except ValueError:
        return jsonify({"message": "Invalid user identity"}), 401

    vehicles = Vehicle.query.filter_by(user_id=user_id_int).order_by(Vehicle.id.desc()).all()

    return jsonify([
        {
            "id": v.id,
            "make": v.make,
            "model": v.model,
            "year": v.year,
            "plate_number": v.plate_number,
            "image_url": v.image_url,
        } for v in vehicles
    ])


@vehicle_bp.route("/<int:vehicle_id>", methods=["GET", "PUT", "DELETE", "OPTIONS"])
def manage_vehicle(vehicle_id):
    if request.method == "OPTIONS":
        return "", 200

    verify_jwt_in_request()
    user_id = str(get_jwt_identity())
    try:
        user_id_int = int(user_id)
    except ValueError:
        return jsonify({"message": "Invalid user identity"}), 401

    v = Vehicle.query.filter_by(id=vehicle_id, user_id=user_id_int).first()

    if not v:
        return jsonify({"message": "Vehicle not found"}), 404

    if request.method == "DELETE":
        db.session.delete(v)
        db.session.commit()
        return jsonify({"message": "Vehicle deleted"}), 200

    if request.method == "PUT":
        data = request.get_json() or {}
        required = ["make", "model", "year", "plate_number"]

        if not all(field in data and str(data[field]).strip() for field in required):
            return jsonify({"message": "Missing fields"}), 400

        try:
            year = int(data["year"])
        except (TypeError, ValueError):
            return jsonify({"message": "Year must be a number"}), 400

        image_url = data.get("image_url")
        if image_url is not None:
            image_url = str(image_url).strip() or None

        v.make = str(data["make"]).strip()
        v.model = str(data["model"]).strip()
        v.year = year
        v.plate_number = str(data["plate_number"]).strip()
        v.image_url = image_url

        db.session.commit()

        return jsonify({
            "message": "Vehicle updated",
            "vehicle": {
                "id": v.id,
                "make": v.make,
                "model": v.model,
                "year": v.year,
                "plate_number": v.plate_number,
                "image_url": v.image_url,
            }
        }), 200

    return jsonify({
        "id": v.id,
        "make": v.make,
        "model": v.model,
        "year": v.year,
        "plate_number": v.plate_number,
        "image_url": v.image_url,
    })


@vehicle_bp.route("/<int:vehicle_id>/records", methods=["GET"])
def get_vehicle_records(vehicle_id):
    verify_jwt_in_request()
    user_id = str(get_jwt_identity())

    user = User.query.filter_by(id=user_id).first()
    if not user:
        return jsonify({"message": "User not found"}), 404

    vehicle = Vehicle.query.filter_by(id=vehicle_id).first()
    if not vehicle:
        return jsonify({"message": "Vehicle not found"}), 404

    # Vehicle owners and mechanics can both view service records.
    if (user.role or "user") != "mechanic":
        if str(vehicle.user_id) != str(user.id):
            return jsonify({"message": "Forbidden"}), 403

    records = Record.query.filter_by(vehicle_id=vehicle.id).order_by(Record.created_at.desc()).all()

    return jsonify([
        {
            "id": record.id,
            "title": record.title,
            "description": record.description,
            "cost": record.cost,
            "created_at": record.created_at.isoformat() if record.created_at else None,
            "mechanic_id": record.mechanic_id,
            "mechanic_email": record.mechanic.email if record.mechanic else None,
        }
        for record in records
    ])
