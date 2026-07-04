from flask import Blueprint, request, jsonify
from flask_jwt_extended import create_access_token, get_jwt_identity, verify_jwt_in_request
from sqlalchemy import cast, Integer

from app import db
from app.models.user import User

auth_bp = Blueprint("auth", __name__)


def _next_user_id():
    max_id = db.session.query(db.func.max(cast(User.id, Integer))).scalar()
    return str((max_id or 0) + 1)


def _display_name_from_email(email):
    local_part = str(email or "").split("@")[0].replace(".", " ").replace("_", " ").strip()
    return " ".join(part.capitalize() for part in local_part.split() if part) or "Driver"


def _serialize_user(user):
    return {
        "id": user.id,
        "name": user.name,
        "email": user.email,
        "role": user.role,
        "garage_name": user.garage_name,
        "photo_url": user.photo_url,
        "skills": user.skills,
        "service_area": user.service_area,
        "availability": user.availability,
        "rating": user.rating,
    }


@auth_bp.route("/login", methods=["POST"])
def login():
    data = request.get_json()

    if not data or "email" not in data or "password" not in data or "role" not in data:
        return jsonify({"message": "Email, password, and role are required"}), 400

    email = data["email"].strip().lower()
    password = data["password"]
    role = str(data["role"]).strip().lower()
    name = str(data.get("name", "")).strip()
    garage_name = str(data.get("garage_name", "")).strip()
    if role not in {"user", "mechanic"}:
        return jsonify({"message": "Role must be user or mechanic"}), 400
    if role == "mechanic" and not garage_name:
        return jsonify({"message": "garage_name is required for mechanic accounts"}), 400

    user = User.query.filter_by(email=email).first()

    if user:
        if not user.check_password(password):
            return jsonify({"message": "Invalid email or password"}), 401
        if (user.role or "user") != role:
            return jsonify({"message": f"This account is registered as {user.role}. Choose the correct role."}), 403
        if name and user.name != name:
            user.name = name
        elif not (user.name or "").strip():
            user.name = _display_name_from_email(email)
        if role == "mechanic" and garage_name and user.garage_name != garage_name:
            user.garage_name = garage_name
        db.session.commit()
    else:
        user = User(
            id=_next_user_id(),
            name=name or _display_name_from_email(email),
            garage_name=garage_name or None,
            email=email,
            role=role,
        )
        user.set_password(password)
        db.session.add(user)
        db.session.commit()

    access_token = create_access_token(identity=user.id)

    return jsonify(
        access_token=access_token,
        role=user.role,
        name=user.name,
        garage_name=user.garage_name,
        photo_url=user.photo_url,
        skills=user.skills,
        service_area=user.service_area,
        availability=user.availability,
        rating=user.rating,
    )


@auth_bp.route("/me", methods=["GET", "PUT"])
def manage_me():
    verify_jwt_in_request()
    user_id = str(get_jwt_identity())

    user = User.query.filter_by(id=user_id).first()
    if not user:
        return jsonify({"message": "User not found"}), 404

    if request.method == "GET":
        return jsonify(_serialize_user(user))

    data = request.get_json() or {}
    if "name" in data:
        user.name = str(data.get("name", "")).strip() or user.name
    if "garage_name" in data and (user.role or "user") == "mechanic":
        garage_name = str(data.get("garage_name", "")).strip()
        if not garage_name:
            return jsonify({"message": "garage_name is required for mechanic accounts"}), 400
        user.garage_name = garage_name
    if "photo_url" in data:
        user.photo_url = str(data.get("photo_url", "")).strip() or None
    if "skills" in data:
        user.skills = str(data.get("skills", "")).strip() or None
    if "service_area" in data:
        user.service_area = str(data.get("service_area", "")).strip() or None
    if "availability" in data and (user.role or "user") == "mechanic":
        availability = str(data.get("availability", "")).strip().lower()
        if availability not in {"online", "offline"}:
            return jsonify({"message": "availability must be online or offline"}), 400
        user.availability = availability
    if "rating" in data and (user.role or "user") == "mechanic":
        try:
            user.rating = float(data.get("rating"))
        except (TypeError, ValueError):
            return jsonify({"message": "rating must be a valid number"}), 400

    db.session.commit()
    return jsonify({"message": "Profile updated", "user": _serialize_user(user)})
