"""Reglas de negocio de disponibilidad y reservas (CU-07 / HU04)."""
from datetime import date, datetime, time, timedelta
from decimal import ROUND_HALF_UP, Decimal

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models import STATUS_CONFIRMED, Court, CourtSchedule, Reservation

CONFLICT_DETAIL = "La cancha ya está reservada en esa franja"


def now() -> datetime:
    """Hora local del servidor; aislada para poder fijarla en pruebas."""
    return datetime.now()


def hours_between(start: time, end: time) -> Decimal:
    delta = datetime.combine(date.min, end) - datetime.combine(date.min, start)
    return Decimal(delta.seconds) / Decimal(3600)


def money(value: Decimal) -> Decimal:
    return value.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def schedule_for(court: Court, day: date) -> CourtSchedule | None:
    return next((s for s in court.schedules if s.day_of_week == day.weekday()), None)


def confirmed_reservations(db: Session, court_id: int, start: date, end: date) -> list[Reservation]:
    return list(db.scalars(
        select(Reservation).where(
            Reservation.court_id == court_id,
            Reservation.status == STATUS_CONFIRMED,
            Reservation.reservation_date.between(start, end),
        )
    ))


def overlaps(a_start: time, a_end: time, b_start: time, b_end: time) -> bool:
    return a_start < b_end and b_start < a_end


def day_slots(court: Court, day: date, reservations: list[Reservation], current: datetime) -> dict:
    schedule = schedule_for(court, day)
    slots = []
    if schedule:
        hour = schedule.open_time.hour
        while hour < schedule.close_time.hour:
            start, end = time(hour), time(hour + 1)  # hour + 1 <= close_time.hour <= 23
            if any(overlaps(start, end, r.start_time, r.end_time) for r in reservations if r.reservation_date == day):
                state = "booked"
            elif datetime.combine(day, start) <= current:
                state = "past"
            else:
                state = "available"
            slots.append({"start_time": start.strftime("%H:%M"), "end_time": end.strftime("%H:%M"), "status": state})
            hour += 1
    return {
        "date": day,
        "day_of_week": day.weekday(),
        "open_time": schedule.open_time.strftime("%H:%M") if schedule else None,
        "close_time": schedule.close_time.strftime("%H:%M") if schedule else None,
        "slots": slots,
    }


def availability(db: Session, court: Court, start: date, days: int) -> dict:
    end = start + timedelta(days=days - 1)
    reservations = confirmed_reservations(db, court.id, start, end)
    current = now()
    return {
        "court_id": court.id,
        "court_name": court.name,
        "hourly_rate": court.hourly_rate,
        "days": [day_slots(court, start + timedelta(days=i), reservations, current) for i in range(days)],
    }


def lock_active_court(db: Session, court_id: int) -> Court:
    """Bloquea la fila de la cancha (SELECT … FOR UPDATE) para serializar reservas concurrentes sobre ella."""
    court = db.scalars(select(Court).where(Court.id == court_id).with_for_update()).first()
    if not court or not court.is_active:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Cancha no encontrada")
    return court


def validate_slot(db: Session, court: Court, day: date, start: time, end: time, exclude_id: int | None = None) -> None:
    if datetime.combine(day, start) <= now():
        raise HTTPException(422, "No puedes reservar una fecha u hora pasada")
    schedule = schedule_for(court, day)
    if not schedule:
        raise HTTPException(422, "La cancha no abre ese día")
    if start < schedule.open_time or end > schedule.close_time:
        raise HTTPException(
            422,
            f"La franja está fuera del horario de la cancha ({schedule.open_time:%H:%M}–{schedule.close_time:%H:%M})",
        )
    conflict = db.scalars(
        select(Reservation.id).where(
            Reservation.court_id == court.id,
            Reservation.reservation_date == day,
            Reservation.status == STATUS_CONFIRMED,
            Reservation.start_time < end,
            Reservation.end_time > start,
            Reservation.id != (exclude_id or 0),
        ).limit(1)
    ).first()
    if conflict:
        raise HTTPException(status.HTTP_409_CONFLICT, CONFLICT_DETAIL)


def apply_slot(reservation: Reservation, court: Court, day: date, start: time, end: time) -> None:
    """Asigna la franja y congela la tarifa vigente en hourly_rate_snapshot."""
    reservation.court_id = court.id
    reservation.reservation_date = day
    reservation.start_time = start
    reservation.end_time = end
    reservation.hourly_rate_snapshot = court.hourly_rate
    reservation.total_amount = money(court.hourly_rate * hours_between(start, end))


def commit_or_conflict(db: Session) -> None:
    """COMMIT; si el índice único parcial uq_active_court_slot rechaza la fila → ROLLBACK y 409."""
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, CONFLICT_DETAIL) from exc
