import os
import smtplib
import threading
import time
from datetime import datetime, timedelta
from email.message import EmailMessage

from flask import current_app

from app import db
from app.models.record import Record
from app.models.reminder import Reminder
from app.models.user import User
from app.models.vehicle import Vehicle


def _normalize_email(value):
    return str(value or "").strip().lower()


def send_reminder_email(recipient_email, subject, message):
    recipient = _normalize_email(recipient_email)
    if not recipient:
        return "skipped", "Customer email is missing"

    mail_server = current_app.config.get("MAIL_SERVER")
    mail_sender = current_app.config.get("MAIL_SENDER")
    if not mail_server or not mail_sender:
        return "not_configured", "MAIL_SERVER or MAIL_SENDER is not configured"

    email_message = EmailMessage()
    email_message["Subject"] = subject
    email_message["From"] = mail_sender
    email_message["To"] = recipient
    email_message.set_content(message)

    mail_port = current_app.config.get("MAIL_PORT", 587)
    mail_username = current_app.config.get("MAIL_USERNAME")
    mail_password = current_app.config.get("MAIL_PASSWORD")
    use_tls = bool(current_app.config.get("MAIL_USE_TLS", True))

    try:
        with smtplib.SMTP(mail_server, mail_port, timeout=20) as smtp:
            if use_tls:
                smtp.starttls()
            if mail_username and mail_password:
                smtp.login(mail_username, mail_password)
            smtp.send_message(email_message)
    except Exception as exc:  # pragma: no cover - depends on environment mail config
        return "failed", str(exc)

    return "sent", None


def generate_monthly_reminders_for_mechanic(mechanic_id):
    mechanic = User.query.filter_by(id=str(mechanic_id)).first()
    if not mechanic:
        return {"message": "User not found", "created": 0, "emailed": 0}
    if (mechanic.role or "user") != "mechanic":
        return {"message": "Only mechanics can generate reminders", "created": 0, "emailed": 0}

    records = (
        db.session.query(Record, Vehicle, User)
        .join(Vehicle, Vehicle.id == Record.vehicle_id)
        .outerjoin(User, User.id == Vehicle.user_id)
        .filter(Record.mechanic_id == mechanic.id)
        .order_by(Record.created_at.desc())
        .all()
    )

    now = datetime.utcnow()
    cooldown_threshold = now - timedelta(days=30)
    created_count = 0
    emailed_count = 0
    touched_pairs = set()

    for record, vehicle, owner in records:
        target_email = _normalize_email(record.customer_email)
        if not target_email and owner and (owner.role or "user") == "user":
            target_email = _normalize_email(owner.email)

        if not target_email:
            continue

        pair = (vehicle.id, target_email)
        if pair in touched_pairs:
            continue
        touched_pairs.add(pair)

        last_reminder = (
            Reminder.query
            .filter_by(
                mechanic_id=mechanic.id,
                vehicle_id=vehicle.id,
                customer_email=target_email,
            )
            .order_by(Reminder.sent_at.desc())
            .first()
        )

        if last_reminder and last_reminder.sent_at and last_reminder.sent_at > cooldown_threshold:
            continue

        customer_user = User.query.filter_by(email=target_email).first()
        reminder = Reminder(
            user_id=customer_user.id if customer_user else str(vehicle.user_id),
            mechanic_id=mechanic.id,
            vehicle_id=vehicle.id,
            customer_email=target_email,
            message=(
                f"Monthly check-up reminder: your {vehicle.make} {vehicle.model} "
                f"({vehicle.plate_number}) is due for a routine service."
            ),
        )
        subject = f"Service reminder for {vehicle.make} {vehicle.model}"
        delivery_status, delivery_error = send_reminder_email(
            target_email,
            subject,
            (
                f"Hello,\n\nThis is your monthly service reminder from {mechanic.email}.\n"
                f"Your {vehicle.year} {vehicle.make} {vehicle.model} with plate number "
                f"{vehicle.plate_number} is due for a routine check-up.\n\n"
                "Please book your next service visit.\n"
            ),
        )
        reminder.delivery_status = delivery_status
        reminder.delivery_error = delivery_error

        db.session.add(reminder)
        created_count += 1
        if delivery_status == "sent":
            emailed_count += 1

    db.session.commit()

    return {
        "message": "Monthly reminder generation completed",
        "created": created_count,
        "emailed": emailed_count,
    }


def generate_monthly_reminders_for_all_mechanics():
    mechanic_ids = [
        mechanic.id
        for mechanic in User.query.filter_by(role="mechanic").all()
    ]

    total_created = 0
    total_emailed = 0
    for mechanic_id in mechanic_ids:
        result = generate_monthly_reminders_for_mechanic(mechanic_id)
        total_created += result.get("created", 0)
        total_emailed += result.get("emailed", 0)

    return {
        "message": "Automated monthly reminder scan completed",
        "created": total_created,
        "emailed": total_emailed,
    }


def start_reminder_scheduler(app):
    interval_hours = int(os.getenv("REMINDER_SCAN_INTERVAL_HOURS", "24"))
    if interval_hours <= 0:
        return

    def _run_loop():
        with app.app_context():
            while True:
                try:
                    generate_monthly_reminders_for_all_mechanics()
                except Exception:
                    app.logger.exception("Monthly reminder scheduler failed")
                time.sleep(interval_hours * 60 * 60)

    if app.config.get("REMINDER_SCHEDULER_STARTED"):
        return

    app.config["REMINDER_SCHEDULER_STARTED"] = True
    thread = threading.Thread(target=_run_loop, daemon=True, name="monthly-reminders")
    thread.start()
