"""Datos demo: se insertan solo si las tablas correspondientes están vacías (idempotente)."""
from datetime import time
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import ROLE_ADMIN, ROLE_CLIENT, Court, CourtSchedule, User
from app.security import hash_password

DEMO_USERS = [
    {"email": "admin@playgrid.com", "full_name": "Administrador", "password": "Admin123!", "role": ROLE_ADMIN},
    {"email": "demo@playgrid.com", "full_name": "Cliente demo", "password": "Demo123!", "role": ROLE_CLIENT},
]

# (nombre, deporte, descripción, tarifa, {día: (apertura, cierre)})
WEEKDAYS = range(0, 5)
DEMO_COURTS = [
    ("Cancha Central", "Fútbol 5", "Superficie sintética cubierta", "25.00", {**{d: (6, 22) for d in WEEKDAYS}, 5: (8, 22), 6: (8, 20)}),
    ("Arena Norte", "Pádel", "Pista panorámica con iluminación LED", "18.00", {**{d: (7, 23) for d in WEEKDAYS}, 5: (8, 23), 6: (8, 21)}),
    ("Court Green", "Tenis", "Cancha rápida al aire libre", "20.00", {**{d: (6, 21) for d in WEEKDAYS}, 5: (7, 19)}),
    ("Domo Sur", "Básquetbol", "Duela techada con graderías", "22.00", {**{d: (8, 22) for d in WEEKDAYS}, 5: (9, 20), 6: (9, 18)}),
]


def default_schedules() -> list[CourtSchedule]:
    return [CourtSchedule(day_of_week=d, open_time=time(6), close_time=time(22)) for d in range(7)]


def seed_demo_data(db: Session) -> None:
    if db.scalar(select(User.id).limit(1)) is None:
        db.add_all(User(email=u["email"], full_name=u["full_name"], password_hash=hash_password(u["password"]), role=u["role"]) for u in DEMO_USERS)
    if db.scalar(select(Court.id).limit(1)) is None:
        for name, sport, description, rate, hours in DEMO_COURTS:
            court = Court(name=name, sport_type=sport, description=description, hourly_rate=Decimal(rate))
            court.schedules = [CourtSchedule(day_of_week=d, open_time=time(o), close_time=time(c)) for d, (o, c) in sorted(hours.items())]
            db.add(court)
    db.commit()
