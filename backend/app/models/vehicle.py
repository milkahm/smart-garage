from app import db

class Vehicle(db.Model):
    __tablename__ = "vehicle"   # 🔴 REQUIRED for FK consistency

    id = db.Column(db.Integer, primary_key=True)

    user_id = db.Column(
        db.Integer,
        db.ForeignKey("user.id"),
        nullable=False
    )

    make = db.Column(db.String(50), nullable=False)
    model = db.Column(db.String(50), nullable=False)
    year = db.Column(db.Integer, nullable=False)
    plate_number = db.Column(db.String(20), nullable=False)
    image_url = db.Column(db.Text, nullable=True)
