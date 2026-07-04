import json
from urllib import request as urlrequest
from urllib.error import URLError, HTTPError

from flask import Blueprint, jsonify, request
from flask_jwt_extended import verify_jwt_in_request

places_bp = Blueprint("places", __name__)


@places_bp.route("/nearby", methods=["GET"])
def nearby_places():
    verify_jwt_in_request()

    lat = request.args.get("lat", type=float)
    lng = request.args.get("lng", type=float)
    place_type = request.args.get("type", type=str)

    if lat is None or lng is None or not place_type:
        return jsonify({"message": "lat, lng, and type are required"}), 400

    place_type = place_type.strip().lower()
    amenity_map = {
        "mechanic": "car_repair",
        "gas_station": "fuel",
        "petrol_station": "fuel",
    }
    amenity = amenity_map.get(place_type)
    if not amenity:
        return jsonify({"message": "Invalid type"}), 400

    overpass_query = f"""
    [out:json][timeout:25];
    (
      node["amenity"="{amenity}"](around:5000,{lat},{lng});
      way["amenity"="{amenity}"](around:5000,{lat},{lng});
      relation["amenity"="{amenity}"](around:5000,{lat},{lng});
    );
    out center 20;
    """

    body = f"data={overpass_query}".encode("utf-8")
    req = urlrequest.Request(
        "https://overpass-api.de/api/interpreter",
        data=body,
        headers={"Content-Type": "application/x-www-form-urlencoded"},
        method="POST",
    )

    try:
        with urlrequest.urlopen(req, timeout=30) as resp:
            payload = json.loads(resp.read().decode("utf-8"))
    except (HTTPError, URLError, TimeoutError) as exc:
        return jsonify({"message": "Failed to fetch nearby places", "error": str(exc)}), 502

    results = []
    for element in payload.get("elements", []):
        tags = element.get("tags", {})
        center = element.get("center", {})
        results.append({
            "place_id": f"{element.get('type')}-{element.get('id')}",
            "name": tags.get("name", "Unnamed"),
            "vicinity": tags.get("addr:street", "Address unavailable"),
            "lat": element.get("lat") or center.get("lat"),
            "lng": element.get("lon") or center.get("lon"),
        })

    return jsonify({"results": results[:20]})
