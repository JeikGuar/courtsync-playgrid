from datetime import date, datetime, timedelta, timezone
from enum import Enum
from threading import Lock
from typing import Optional
from uuid import uuid4

from fastapi import Depends, FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import OAuth2PasswordBearer, OAuth2PasswordRequestForm
from jose import JWTError, jwt
from passlib.context import CryptContext
from pydantic import BaseModel, ConfigDict, EmailStr, Field

SECRET_KEY = "playgrid-development-secret-change-in-production"
ALGORITHM = "HS256"
pwd_context = CryptContext(schemes=["pbkdf2_sha256"], deprecated="auto")
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login")
DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]


def default_schedule() -> dict[str, list[str]]:
    return {day: [f"{hour:02d}:00" for hour in range(6, 22)] for day in DAYS}


class Role(str, Enum):
    client = "client"
    admin = "admin"


class User(BaseModel):
    id: str
    name: str
    email: EmailStr
    password_hash: str
    role: Role = Role.client


class Court(BaseModel):
    id: str
    name: str
    sport: str
    description: str = ""
    price_per_hour: float = Field(gt=0)
    opening_time: str = "06:00"
    closing_time: str = "22:00"
    weekly_schedule: dict[str, list[str]] = Field(default_factory=default_schedule)
    active: bool = True


class Booking(BaseModel):
    id: str
    court_id: str
    user_id: str
    booking_date: date
    start_time: str
    end_time: str
    price: float
    status: str = "confirmed"
    created_at: datetime


class RegisterRequest(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)


class CourtRequest(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    sport: str = Field(min_length=2, max_length=40)
    description: str = ""
    price_per_hour: float = Field(gt=0)
    opening_time: str = "06:00"
    closing_time: str = "22:00"
    weekly_schedule: dict[str, list[str]] = Field(default_factory=default_schedule)
    active: bool = True


class BookingRequest(BaseModel):
    court_id: str
    booking_date: date
    start_time: str
    end_time: str


class MemoryStore:
    def __init__(self):
        self.lock = Lock()
        self.users: dict[str, User] = {}
        self.courts: dict[str, Court] = {}
        self.bookings: dict[str, Booking] = {}
        admin = User(id="user-admin", name="Administrador", email="admin@playgrid.com", password_hash=pwd_context.hash("Admin123!"), role=Role.admin)
        client = User(id="user-demo", name="Cliente demo", email="demo@playgrid.com", password_hash=pwd_context.hash("Demo123!"), role=Role.client)
        self.users[admin.id] = admin
        self.users[client.id] = client
        for court in [
            Court(id="court-1", name="Cancha Central", sport="Fútbol 5", description="Superficie sintética cubierta", price_per_hour=25),
            Court(id="court-2", name="Arena Norte", sport="Pádel", description="Pista panorámica", price_per_hour=18),
            Court(id="court-3", name="Court Green", sport="Tenis", description="Cancha rápida al aire libre", price_per_hour=20),
        ]:
            self.courts[court.id] = court


store = MemoryStore()
app = FastAPI(title="PlayGrid API", version="0.1.0")
app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:5173", "http://localhost:3000"], allow_credentials=True, allow_methods=["*"], allow_headers=["*"])


def token_for(user: User) -> str:
    return jwt.encode({"sub": user.id, "exp": datetime.now(timezone.utc) + timedelta(hours=8)}, SECRET_KEY, algorithm=ALGORITHM)


def current_user(token: str = Depends(oauth2_scheme)) -> User:
    credentials = HTTPException(status_code=401, detail="Token inválido", headers={"WWW-Authenticate": "Bearer"})
    try:
        user_id = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM]).get("sub")
        if not user_id or user_id not in store.users:
            raise credentials
        return store.users[user_id]
    except JWTError as exc:
        raise credentials from exc


def admin_user(user: User = Depends(current_user)) -> User:
    if user.role != Role.admin:
        raise HTTPException(status_code=403, detail="Se requiere rol de administrador")
    return user


@app.get("/api/health")
def health():
    return {"status": "ok", "database": "in-memory"}


@app.post("/api/auth/register", status_code=201)
def register(payload: RegisterRequest):
    if any(u.email.lower() == payload.email.lower() for u in store.users.values()):
        raise HTTPException(status_code=409, detail="El correo ya está registrado")
    user = User(id=str(uuid4()), name=payload.name, email=payload.email, password_hash=pwd_context.hash(payload.password))
    store.users[user.id] = user
    return {"access_token": token_for(user), "token_type": "bearer", "user": {"id": user.id, "name": user.name, "email": user.email, "role": user.role}}


@app.post("/api/auth/login")
def login(form: OAuth2PasswordRequestForm = Depends()):
    user = next((u for u in store.users.values() if u.email.lower() == form.username.lower()), None)
    if not user or not pwd_context.verify(form.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Correo o contraseña incorrectos")
    return {"access_token": token_for(user), "token_type": "bearer", "user": {"id": user.id, "name": user.name, "email": user.email, "role": user.role}}


@app.get("/api/auth/me")
def me(user: User = Depends(current_user)):
    return {"id": user.id, "name": user.name, "email": user.email, "role": user.role}


@app.get("/api/courts", response_model=list[Court])
def list_courts(sport: Optional[str] = None, min_price: Optional[float] = None, max_price: Optional[float] = None, include_inactive: bool = False, _: User = Depends(current_user)):
    courts = [c for c in store.courts.values() if (include_inactive or c.active)]
    if sport:
        courts = [c for c in courts if c.sport.lower() == sport.lower()]
    if min_price is not None:
        courts = [c for c in courts if c.price_per_hour >= min_price]
    if max_price is not None:
        courts = [c for c in courts if c.price_per_hour <= max_price]
    return courts


@app.post("/api/courts", response_model=Court, status_code=201)
def create_court(payload: CourtRequest, _: User = Depends(admin_user)):
    court = Court(id=str(uuid4()), **payload.model_dump())
    store.courts[court.id] = court
    return court


@app.put("/api/courts/{court_id}", response_model=Court)
def update_court(court_id: str, payload: CourtRequest, _: User = Depends(admin_user)):
    if court_id not in store.courts:
        raise HTTPException(404, "Cancha no encontrada")
    court = Court(id=court_id, **payload.model_dump())
    store.courts[court_id] = court
    return court


@app.delete("/api/courts/{court_id}")
def deactivate_court(court_id: str, _: User = Depends(admin_user)):
    if court_id not in store.courts:
        raise HTTPException(404, "Cancha no encontrada")
    store.courts[court_id].active = False
    return {"message": "Cancha desactivada"}


@app.get("/api/bookings", response_model=list[Booking])
def list_bookings(user: User = Depends(current_user)):
    return [b for b in store.bookings.values() if user.role == Role.admin or b.user_id == user.id]


@app.get("/api/availability")
def availability(court_id: str, booking_date: date, user: User = Depends(current_user)):
    court = store.courts.get(court_id)
    if not court or not court.active:
        raise HTTPException(404, "Cancha no encontrada")
    day_name = booking_date.strftime("%A").lower()
    scheduled = court.weekly_schedule.get(day_name, [])
    booked = [b for b in store.bookings.values() if b.court_id == court_id and b.booking_date == booking_date and b.status == "confirmed"]
    booked_slots = [{"start_time": b.start_time, "end_time": b.end_time} for b in booked]
    available_slots = [slot for slot in scheduled if not any(overlaps(slot, f"{int(slot[:2]) + 1:02d}:00", b["start_time"], b["end_time"]) for b in booked_slots)]
    return {"court_id": court_id, "date": booking_date, "day": day_name, "scheduled_slots": scheduled, "booked_slots": booked_slots, "available_slots": available_slots}


def overlaps(a_start: str, a_end: str, b_start: str, b_end: str) -> bool:
    return max(a_start, b_start) < min(a_end, b_end)


@app.post("/api/bookings", response_model=Booking, status_code=201)
def create_booking(payload: BookingRequest, user: User = Depends(current_user)):
    court = store.courts.get(payload.court_id)
    if not court or not court.active:
        raise HTTPException(404, "Cancha no encontrada")
    if payload.booking_date < date.today():
        raise HTTPException(422, "No puedes reservar una fecha pasada")
    day_name = payload.booking_date.strftime("%A").lower()
    if payload.start_time not in court.weekly_schedule.get(day_name, []):
        raise HTTPException(422, "La cancha no está disponible en ese día y horario")
    if payload.start_time >= payload.end_time or payload.start_time < court.opening_time or payload.end_time > court.closing_time:
        raise HTTPException(422, "La franja está fuera del horario de la cancha")
    with store.lock:
        conflict = any(b.court_id == payload.court_id and b.booking_date == payload.booking_date and b.status == "confirmed" and overlaps(payload.start_time, payload.end_time, b.start_time, b.end_time) for b in store.bookings.values())
        if conflict:
            raise HTTPException(409, "La cancha ya está reservada en esa franja")
        hours = (datetime.strptime(payload.end_time, "%H:%M") - datetime.strptime(payload.start_time, "%H:%M")).seconds / 3600
        booking = Booking(id=str(uuid4()), user_id=user.id, price=round(hours * court.price_per_hour, 2), created_at=datetime.now(timezone.utc), **payload.model_dump())
        store.bookings[booking.id] = booking
        return booking


@app.put("/api/bookings/{booking_id}", response_model=Booking)
def update_booking(booking_id: str, payload: BookingRequest, user: User = Depends(current_user)):
    booking = store.bookings.get(booking_id)
    if not booking or (booking.user_id != user.id and user.role != Role.admin) or booking.status != "confirmed":
        raise HTTPException(404, "Reserva no encontrada")
    court = store.courts.get(payload.court_id)
    if not court or not court.active:
        raise HTTPException(404, "Cancha no encontrada")
    day_name = payload.booking_date.strftime("%A").lower()
    if payload.start_time not in court.weekly_schedule.get(day_name, []) or payload.start_time >= payload.end_time or payload.start_time < court.opening_time or payload.end_time > court.closing_time:
        raise HTTPException(422, "La franja está fuera de la disponibilidad de la cancha")
    with store.lock:
        conflict = any(b.id != booking_id and b.court_id == payload.court_id and b.booking_date == payload.booking_date and b.status == "confirmed" and overlaps(payload.start_time, payload.end_time, b.start_time, b.end_time) for b in store.bookings.values())
        if conflict:
            raise HTTPException(409, "La cancha ya está reservada en esa franja")
        hours = (datetime.strptime(payload.end_time, "%H:%M") - datetime.strptime(payload.start_time, "%H:%M")).seconds / 3600
        booking.court_id = payload.court_id
        booking.booking_date = payload.booking_date
        booking.start_time = payload.start_time
        booking.end_time = payload.end_time
        booking.price = round(hours * court.price_per_hour, 2)
        return booking


@app.patch("/api/bookings/{booking_id}/cancel")
def cancel_booking(booking_id: str, user: User = Depends(current_user)):
    booking = store.bookings.get(booking_id)
    if not booking or (booking.user_id != user.id and user.role != Role.admin):
        raise HTTPException(404, "Reserva no encontrada")
    booking.status = "cancelled"
    return booking


@app.get("/api/reports/summary")
def report_summary(start_date: Optional[date] = None, end_date: Optional[date] = None, court_id: Optional[str] = None, _: User = Depends(admin_user)):
    active = [b for b in store.bookings.values() if b.status == "confirmed" and (not start_date or b.booking_date >= start_date) and (not end_date or b.booking_date <= end_date) and (not court_id or b.court_id == court_id)]
    by_court = {c.id: {"court": c.name, "bookings": 0, "revenue": 0.0} for c in store.courts.values()}
    for booking in active:
        if booking.court_id not in by_court:
            continue
        by_court[booking.court_id]["bookings"] += 1
        by_court[booking.court_id]["revenue"] += booking.price
    usage_hours = sum((datetime.strptime(b.end_time, "%H:%M") - datetime.strptime(b.start_time, "%H:%M")).seconds / 3600 for b in active)
    return {"filters": {"start_date": start_date, "end_date": end_date, "court_id": court_id}, "total_bookings": len(active), "usage_hours": round(usage_hours, 2), "total_revenue": round(sum(b.price for b in active), 2), "courts": list(by_court.values())}
