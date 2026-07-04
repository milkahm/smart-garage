from app import db
from werkzeug.security import generate_password_hash, check_password_hash

class User(db.Model):
    id = db.Column(db.String(128), primary_key=True)
    name = db.Column(db.String(120), nullable=True)
    garage_name = db.Column(db.String(120), nullable=True)
    photo_url = db.Column(db.Text, nullable=True)
    skills = db.Column(db.Text, nullable=True)
    service_area = db.Column(db.String(160), nullable=True)
    availability = db.Column(db.String(20), nullable=False, default="offline")
    rating = db.Column(db.Float, nullable=False, default=5.0)
    email = db.Column(db.String(120), unique=True, nullable=False)
    password_hash = db.Column(db.String(128), nullable=False)
    role = db.Column(db.String(20), nullable=False, default="user")

    vehicles = db.relationship('Vehicle', backref='owner', lazy=True)

    def set_password(self, password):
        self.password_hash = generate_password_hash(password)

    def check_password(self, password):
        return check_password_hash(self.password_hash, password)
