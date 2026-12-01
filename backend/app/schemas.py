"""Esquemas de entrada/salida de la API. Las horas viajan como "HH:MM" y los importes como números."""
from datetime import date, datetime, time
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, PlainSerializer, field_validator, model_validator

HourTime = Annotated[time, PlainSerializer(lambda t: t.strftime("%H:%M"), return_type=str, when_used="json")]
Money = Annotated[float, PlainSerializer(lambda v: round(float(v), 2), return_type=float, when_used="json")]
Role = Literal["cliente", "administrador"]


def _whole_hour(value: time) -> time:
    if value.minute or value.second or value.microsecond:
        raise ValueError("Las horas deben ser en punto (HH:00)")
    return value


# ---------- Usuarios / autenticación ----------
class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    email: EmailStr
    full_name: str
    role: Role
    is_active: bool
    created_at: datetime


class RegisterRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class UserUpdate(BaseModel):
    role: Role | None = None
    is_active: bool | None = None


# ---------- Canchas y horarios ----------
class ScheduleIn(BaseModel):
    day_of_week: int = Field(ge=0, le=6, description="0 = lunes … 6 = domingo")
    open_time: HourTime
    close_time: HourTime

    _hours = field_validator("open_time", "close_time")(_whole_hour)

    @model_validator(mode="after")
    def _order(self):
        if self.open_time >= self.close_time:
            raise ValueError("open_time debe ser menor que close_time")
        return self


class ScheduleOut(ScheduleIn):
    model_config = ConfigDict(from_attributes=True)
    id: int


class CourtBase(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    sport_type: str = Field(min_length=2, max_length=60)
    description: str | None = None
    hourly_rate: float = Field(gt=0, le=99_999_999)
    is_active: bool = True


def _unique_days(value):
    if value is not None and len({s.day_of_week for s in value}) != len(value):
        raise ValueError("Cada día de la semana solo puede aparecer una vez")
    return value


class CourtCreate(CourtBase):
    schedules: list[ScheduleIn] | None = Field(default=None, description="Si se omite se crea un horario 06:00–22:00 todos los días")

    _unique = field_validator("schedules")(_unique_days)


class CourtUpdate(CourtBase):
    pass


class CourtOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    sport_type: str
    description: str | None
    hourly_rate: Money
    is_active: bool
    created_at: datetime
    schedules: list[ScheduleOut]


class SchedulesReplace(BaseModel):
    schedules: list[ScheduleIn]

    _unique = field_validator("schedules")(_unique_days)


# ---------- Disponibilidad ----------
class SlotOut(BaseModel):
    start_time: str
    end_time: str
    status: Literal["available", "booked", "past"]


class DayAvailability(BaseModel):
    date: date
    day_of_week: int
    open_time: str | None
    close_time: str | None
    slots: list[SlotOut]


class AvailabilityOut(BaseModel):
    court_id: int
    court_name: str
    hourly_rate: Money
    days: list[DayAvailability]


# ---------- Reservas ----------
class ReservationRequest(BaseModel):
    court_id: int
    reservation_date: date
    start_time: HourTime
    end_time: HourTime

    _hours = field_validator("start_time", "end_time")(_whole_hour)

    @model_validator(mode="after")
    def _order(self):
        if self.start_time >= self.end_time:
            raise ValueError("start_time debe ser menor que end_time")
        return self


class ReservationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    user_id: int
    court_id: int
    court_name: str
    user_name: str
    reservation_date: date
    start_time: HourTime
    end_time: HourTime
    hourly_rate_snapshot: Money
    total_amount: Money
    status: Literal["CONFIRMED", "CANCELLED"]
    created_at: datetime
    cancelled_at: datetime | None


# ---------- Reportes ----------
class CourtReport(BaseModel):
    court_id: int
    court: str
    sport_type: str
    reservations: int
    hours: float
    revenue: Money
    occupancy_rate: float


class DayReport(BaseModel):
    date: date
    reservations: int
    hours: float
    revenue: Money


class ReportSummary(BaseModel):
    filters: dict
    total_reservations: int
    cancelled_reservations: int
    usage_hours: float
    available_hours: float
    occupancy_rate: float
    total_revenue: Money
    courts: list[CourtReport]
    by_day: list[DayReport]
    by_weekday: list[dict]
