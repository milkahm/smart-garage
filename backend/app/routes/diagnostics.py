import json
import os
from datetime import datetime

from flask import Blueprint, jsonify, request
from flask_jwt_extended import (
    verify_jwt_in_request,
    get_jwt_identity
)
from app import db
from app.models.user import User
from app.models.vehicle import Vehicle

diagnostics_bp = Blueprint("diagnostics", __name__)

try:
    from openai import OpenAI
except ImportError:
    OpenAI = None


def _analyze_problem(problem_text):
    text = problem_text.lower()

    rules = [
        {
            "keywords": ["battery", "won't start", "wont start", "dead"],
            "issue": "Battery or starter system issue",
            "actions": ["Check battery voltage", "Inspect battery terminals for corrosion", "Test starter motor"]
        },
        {
            "keywords": ["overheat", "temperature", "coolant", "hot"],
            "issue": "Cooling system issue",
            "actions": ["Check coolant level", "Inspect radiator hoses", "Verify cooling fan operation"]
        },
        {
            "keywords": ["brake", "squeak", "grind"],
            "issue": "Brake system wear or damage",
            "actions": ["Inspect brake pads", "Check brake fluid level", "Inspect rotors and calipers"]
        },
        {
            "keywords": ["engine light", "check engine", "misfire", "rough"],
            "issue": "Engine management fault",
            "actions": ["Scan OBD-II codes", "Inspect spark plugs/coils", "Check intake and fuel system"]
        },
        {
            "keywords": ["fuel", "gas", "petrol", "consumption", "mileage"],
            "issue": "Fuel system or efficiency issue",
            "actions": ["Inspect air filter", "Check fuel injectors", "Run ECU diagnostics"]
        },
    ]

    matched = []
    for rule in rules:
        if any(keyword in text for keyword in rule["keywords"]):
            matched.append({
                "issue": rule["issue"],
                "actions": rule["actions"]
            })

    if not matched:
        matched.append({
            "issue": "General mechanical/electrical issue",
            "actions": [
                "Check dashboard warning lights",
                "Perform a full OBD-II scan",
                "Book an inspection with a mechanic"
            ]
        })

    urgency = "normal"
    if any(word in text for word in ["smoke", "fire", "brake fail", "no brakes", "overheat"]):
        urgency = "high"

    return {
        "urgency": urgency,
        "possible_causes": matched,
        "source": "rules"
    }


def _analyze_problem_with_openai(problem_text):
    api_key = os.getenv("OPENAI_API_KEY")
    model = os.getenv("OPENAI_DIAGNOSTICS_MODEL", "gpt-4o-mini")

    if not api_key or OpenAI is None:
        return None

    client = OpenAI(api_key=api_key)

    prompt = (
        "You are an automotive diagnostics assistant. "
        "Given a car problem description, return ONLY valid JSON with this exact schema: "
        "{\"urgency\":\"low|normal|high\","
        "\"possible_causes\":[{\"issue\":\"string\",\"actions\":[\"string\"]}],"
        "\"disclaimer\":\"string\"}. "
        "Keep actions practical and short. No markdown."
    )

    try:
        response = client.responses.create(
            model=model,
            input=[
                {"role": "system", "content": prompt},
                {"role": "user", "content": problem_text},
            ],
        )
        raw_text = response.output_text
    except Exception:
        try:
            response = client.chat.completions.create(
                model=model,
                messages=[
                    {"role": "system", "content": prompt},
                    {"role": "user", "content": problem_text},
                ],
            )
            raw_text = response.choices[0].message.content
        except Exception:
            return None

    try:
        parsed = json.loads(raw_text)
        if not isinstance(parsed, dict):
            return None
        if "urgency" not in parsed or "possible_causes" not in parsed:
            return None
        parsed["source"] = "openai"
        return parsed
    except Exception:
        return None


def _parse_vehicle_details(raw_details):
    if not isinstance(raw_details, dict):
        return None, "Vehicle details are required"

    make = str(raw_details.get("make", "")).strip()
    model = str(raw_details.get("model", "")).strip()
    year_raw = raw_details.get("year")
    plate_number = ""
    if raw_details.get("plate_number") is not None:
        plate_number = str(raw_details.get("plate_number", "")).strip()

    if not make or not model or year_raw is None or str(year_raw).strip() == "":
        return None, "Vehicle make, model, and year are required"

    try:
        year = int(year_raw)
    except (TypeError, ValueError):
        return None, "Vehicle year must be a valid number"

    if year < 1886 or year > datetime.utcnow().year + 1:
        return None, "Vehicle year is out of range"

    return {
        "make": make,
        "model": model,
        "year": year,
        "plate_number": plate_number,
    }, None

@diagnostics_bp.route("/health", methods=["GET"])
def health():
    return jsonify({
        "status": "ok",
        "message": "Backend is running"
    })


@diagnostics_bp.route("/jwt", methods=["GET"])
def jwt_check():
    verify_jwt_in_request()
    user_id = get_jwt_identity()

    return jsonify({
        "jwt_valid": True,
        "identity": user_id,
        "identity_type": str(type(user_id))
    })


@diagnostics_bp.route("/db", methods=["GET"])
def db_check():
    try:
        users = User.query.count()
        vehicles = Vehicle.query.count()

        return jsonify({
            "database": "connected",
            "users": users,
            "vehicles": vehicles
        })
    except Exception as e:
        return jsonify({
            "database": "error",
            "error": str(e)
        }), 500


@diagnostics_bp.route("/analyze", methods=["POST"])
def analyze_problem():
    verify_jwt_in_request()
    user_id = get_jwt_identity()

    data = request.get_json() or {}
    problem = str(data.get("problem", "")).strip()
    vehicle_details, details_error = _parse_vehicle_details(data.get("vehicle_details"))

    if not problem:
        return jsonify({"message": "Problem description is required"}), 400
    if details_error:
        return jsonify({"message": details_error}), 400

    user = User.query.filter_by(id=str(user_id)).first()
    if user and (user.role or "user") != "user":
        return jsonify({"message": "Diagnostics is only available in user mode"}), 403

    plate_text = f", plate {vehicle_details['plate_number']}" if vehicle_details["plate_number"] else ""
    problem_with_context = (
        f"Vehicle details: {vehicle_details['year']} {vehicle_details['make']} "
        f"{vehicle_details['model']}{plate_text}. Problem: {problem}"
    )

    ai_result = _analyze_problem_with_openai(problem_with_context)
    if ai_result:
        return jsonify(ai_result)

    return jsonify(_analyze_problem(problem_with_context))
