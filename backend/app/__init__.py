import os

from flask import Flask
from flask_sqlalchemy import SQLAlchemy
from flask_jwt_extended import JWTManager
from flask_cors import CORS
from sqlalchemy import text

db = SQLAlchemy()
jwt = JWTManager()

def create_app():
    app = Flask(__name__)

    app.config["SQLALCHEMY_DATABASE_URI"] = "sqlite:///garage.db"
    app.config["SQLALCHEMY_TRACK_MODIFICATIONS"] = False
    app.config["JWT_SECRET_KEY"] = "super-secret-key"
    app.config["MAIL_SERVER"] = os.getenv("MAIL_SERVER")
    app.config["MAIL_PORT"] = int(os.getenv("MAIL_PORT", "587"))
    app.config["MAIL_USERNAME"] = os.getenv("MAIL_USERNAME")
    app.config["MAIL_PASSWORD"] = os.getenv("MAIL_PASSWORD")
    app.config["MAIL_SENDER"] = os.getenv("MAIL_SENDER")
    app.config["MAIL_USE_TLS"] = os.getenv("MAIL_USE_TLS", "true").lower() != "false"

    CORS(
        app,
        origins=["http://localhost:3000"],
        allow_headers=["Content-Type", "Authorization"],
        methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"]
    )

    db.init_app(app)
    jwt.init_app(app)

    # Ensure local development DB has required tables.
    with app.app_context():
        from app.models.user import User  # noqa: F401
        from app.models.vehicle import Vehicle  # noqa: F401
        from app.models.record import Record  # noqa: F401
        from app.models.reminder import Reminder  # noqa: F401
        from app.models.booking import Booking  # noqa: F401
        from app.models.chat_message import ChatMessage  # noqa: F401
        from app.models.payment import Payment  # noqa: F401
        db.create_all()
        ensure_vehicle_schema_compatibility()
        ensure_user_schema_compatibility()
        ensure_record_schema_compatibility()
        ensure_reminder_schema_compatibility()
        ensure_booking_schema_compatibility()
        ensure_chat_message_schema_compatibility()
        ensure_payment_schema_compatibility()

    
    from app.routes.auth import auth_bp
    from app.routes.vehicles import vehicle_bp
    from app.routes.diagnostics import diagnostics_bp
    from app.routes.places import places_bp
    from app.routes.records import records_bp
    from app.routes.reminders import reminders_bp
    from app.routes.bookings import bookings_bp
    from app.routes.payments import payments_bp
    from app.services.reminders import start_reminder_scheduler

    app.register_blueprint(auth_bp, url_prefix="/api/auth")
    app.register_blueprint(vehicle_bp, url_prefix="/api/vehicles")
    app.register_blueprint(diagnostics_bp, url_prefix="/api/diagnostics")
    app.register_blueprint(places_bp, url_prefix="/api/places")
    app.register_blueprint(records_bp, url_prefix="/api/records")
    app.register_blueprint(reminders_bp, url_prefix="/api/reminders")
    app.register_blueprint(bookings_bp, url_prefix="/api/bookings")
    app.register_blueprint(payments_bp, url_prefix="/api/payments")

    if not app.debug or os.getenv("WERKZEUG_RUN_MAIN") == "true":
        start_reminder_scheduler(app)

    return app


def ensure_vehicle_schema_compatibility():
    columns = db.session.execute(text("PRAGMA table_info(vehicle)")).fetchall()
    column_names = {column[1] for column in columns}

    if "image_url" not in column_names:
        db.session.execute(text("ALTER TABLE vehicle ADD COLUMN image_url TEXT"))
        db.session.commit()


def ensure_user_schema_compatibility():
    columns = db.session.execute(text("PRAGMA table_info(user)")).fetchall()
    column_names = {column[1] for column in columns}

    if "name" not in column_names:
        db.session.execute(text("ALTER TABLE user ADD COLUMN name TEXT"))
        db.session.execute(text("""
            UPDATE user
            SET name = UPPER(SUBSTR(email, 1, 1)) || SUBSTR(email, 2, INSTR(email, '@') - 2)
            WHERE (name IS NULL OR TRIM(name) = '')
              AND email IS NOT NULL
              AND INSTR(email, '@') > 1
        """))
    if "garage_name" not in column_names:
        db.session.execute(text("ALTER TABLE user ADD COLUMN garage_name TEXT"))
    if "photo_url" not in column_names:
        db.session.execute(text("ALTER TABLE user ADD COLUMN photo_url TEXT"))
    if "skills" not in column_names:
        db.session.execute(text("ALTER TABLE user ADD COLUMN skills TEXT"))
    if "service_area" not in column_names:
        db.session.execute(text("ALTER TABLE user ADD COLUMN service_area TEXT"))
    if "availability" not in column_names:
        db.session.execute(text("ALTER TABLE user ADD COLUMN availability TEXT DEFAULT 'offline'"))
        db.session.execute(text("UPDATE user SET availability = 'offline' WHERE availability IS NULL OR TRIM(availability) = ''"))
    if "rating" not in column_names:
        db.session.execute(text("ALTER TABLE user ADD COLUMN rating FLOAT DEFAULT 5.0"))
        db.session.execute(text("UPDATE user SET rating = 5.0 WHERE rating IS NULL"))
    if "role" not in column_names:
        db.session.execute(text("ALTER TABLE user ADD COLUMN role TEXT DEFAULT 'user'"))
        db.session.execute(text("UPDATE user SET role = 'user' WHERE role IS NULL OR TRIM(role) = ''"))
    db.session.commit()


def ensure_record_schema_compatibility():
    columns = db.session.execute(text("PRAGMA table_info(records)")).fetchall()
    if not columns:
        return

    column_names = {column[1] for column in columns}
    if "mechanic_id" not in column_names:
        db.session.execute(text("ALTER TABLE records ADD COLUMN mechanic_id TEXT"))
    if "customer_email" not in column_names:
        db.session.execute(text("ALTER TABLE records ADD COLUMN customer_email TEXT"))
    db.session.commit()


def ensure_reminder_schema_compatibility():
    columns = db.session.execute(text("PRAGMA table_info(reminders)")).fetchall()
    if not columns:
        return

    column_names = {column[1] for column in columns}
    if "customer_email" not in column_names:
        db.session.execute(text("ALTER TABLE reminders ADD COLUMN customer_email TEXT"))
    if "delivery_status" not in column_names:
        db.session.execute(text("ALTER TABLE reminders ADD COLUMN delivery_status TEXT DEFAULT 'pending'"))
    if "delivery_error" not in column_names:
        db.session.execute(text("ALTER TABLE reminders ADD COLUMN delivery_error TEXT"))
    db.session.commit()


def ensure_booking_schema_compatibility():
    columns = db.session.execute(text("PRAGMA table_info(bookings)")).fetchall()
    if not columns:
        return

    column_names = {column[1] for column in columns}
    if "status" not in column_names:
        db.session.execute(text("ALTER TABLE bookings ADD COLUMN status TEXT DEFAULT 'Received'"))
    if "estimated_cost" not in column_names:
        db.session.execute(text("ALTER TABLE bookings ADD COLUMN estimated_cost FLOAT DEFAULT 0"))
    if "issue_description" not in column_names:
        db.session.execute(text("ALTER TABLE bookings ADD COLUMN issue_description TEXT"))
    if "customer_location" not in column_names:
        db.session.execute(text("ALTER TABLE bookings ADD COLUMN customer_location TEXT"))
    if "eta_minutes" not in column_names:
        db.session.execute(text("ALTER TABLE bookings ADD COLUMN eta_minutes INTEGER"))
    db.session.commit()


def ensure_chat_message_schema_compatibility():
    columns = db.session.execute(text("PRAGMA table_info(chat_messages)")).fetchall()
    if not columns:
        return

    column_names = {column[1] for column in columns}
    if "author_name" not in column_names:
        db.session.execute(text("ALTER TABLE chat_messages ADD COLUMN author_name TEXT DEFAULT 'User'"))
    db.session.commit()


def ensure_payment_schema_compatibility():
    columns = db.session.execute(text("PRAGMA table_info(payments)")).fetchall()
    if not columns:
        return

    column_names = {column[1] for column in columns}
    if "status" not in column_names:
        db.session.execute(text("ALTER TABLE payments ADD COLUMN status TEXT DEFAULT 'paid'"))
    if "receipt_number" not in column_names:
        db.session.execute(text("ALTER TABLE payments ADD COLUMN receipt_number TEXT"))
        db.session.execute(text("""
            UPDATE payments
            SET receipt_number = 'RCPT-' || id
            WHERE receipt_number IS NULL OR TRIM(receipt_number) = ''
        """))
    db.session.commit()
