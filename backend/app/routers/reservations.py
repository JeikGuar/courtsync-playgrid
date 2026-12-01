from datetime import date, datetime

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app.models import ROLE_ADMIN, STATUS_CANCELLED, STATUS_CONFIRMED, Court, Reservation, User
from app.schemas import ReservationOut, ReservationRequest
from app.security import current_user
from app import services
from app.services import apply_slot, commit_or_conflict, lock_active_court, validate_slot

router = APIRouter(prefix="/api/reservations", tags=["reservations"])


def to_out(reservation: Reservation) -> dict:
    return {
        **{c: getattr(reservation, c) for c in ReservationOut.model_fields if hasattr(reservation, c)},
        "court_name": reservation.court.name,
        "user_name": reservation.user.full_name,
    }


def base_query():
    return select(Reservation).options(joinedload(Reservation.court), joinedload(Reservation.user))


def get_owned(db: Session, reservation_id: int, user: User) -> Reservation:
    reservation = db.scalars(base_query().where(Reservation.id == reservation_id)).first()
    if not reservation or (reservation.user_id != user.id and user.role != ROLE_ADMIN):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Reserva no encontrada")
    return reservation


@router.get("", response_model=list[ReservationOut])
def list_reservations(
    status_filter: str | None = Query(None, alias="status", pattern="^(CONFIRMED|CANCELLED)$"),
    court_id: int | None = None,
    start_date: date | None = None,
    end_date: date | None = None,
    user_id: int | None = Query(None, description="Solo administradores"),
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    query = base_query().order_by(Reservation.reservation_date.desc(), Reservation.start_time.desc())
    if user.role != ROLE_ADMIN:
        query = query.where(Reservation.user_id == user.id)
    elif user_id is not None:
        query = query.where(Reservation.user_id == user_id)
    if status_filter:
        query = query.where(Reservation.status == status_filter)
    if court_id is not None:
        query = query.where(Reservation.court_id == court_id)
    if start_date:
        query = query.where(Reservation.reservation_date >= start_date)
    if end_date:
        query = query.where(Reservation.reservation_date <= end_date)
    return [to_out(r) for r in db.scalars(query).all()]


@router.get("/{reservation_id}", response_model=ReservationOut)
def read_reservation(reservation_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    return to_out(get_owned(db, reservation_id, user))


@router.post("", response_model=ReservationOut, status_code=status.HTTP_201_CREATED)
def create_reservation(payload: ReservationRequest, user: User = Depends(current_user), db: Session = Depends(get_db)):
    # BEGIN (implícito) → bloquea cancha → valida horario y solapes → INSERT → COMMIT o 409.
    court = lock_active_court(db, payload.court_id)
    validate_slot(db, court, payload.reservation_date, payload.start_time, payload.end_time)
    reservation = Reservation(user_id=user.id, status=STATUS_CONFIRMED)
    apply_slot(reservation, court, payload.reservation_date, payload.start_time, payload.end_time)
    db.add(reservation)
    commit_or_conflict(db)
    return to_out(get_owned(db, reservation.id, user))


@router.put("/{reservation_id}", response_model=ReservationOut)
def update_reservation(reservation_id: int, payload: ReservationRequest, user: User = Depends(current_user), db: Session = Depends(get_db)):
    reservation = get_owned(db, reservation_id, user)
    if reservation.status != STATUS_CONFIRMED:
        raise HTTPException(status.HTTP_409_CONFLICT, "Solo se pueden modificar reservas confirmadas")
    if user.role != ROLE_ADMIN and datetime.combine(reservation.reservation_date, reservation.start_time) <= services.now():
        raise HTTPException(422, "No puedes modificar una reserva que ya comenzó")
    court = lock_active_court(db, payload.court_id)
    validate_slot(db, court, payload.reservation_date, payload.start_time, payload.end_time, exclude_id=reservation.id)
    apply_slot(reservation, court, payload.reservation_date, payload.start_time, payload.end_time)
    commit_or_conflict(db)
    db.expire(reservation, ["court"])
    return to_out(get_owned(db, reservation.id, user))


@router.patch("/{reservation_id}/cancel", response_model=ReservationOut)
def cancel_reservation(reservation_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    reservation = get_owned(db, reservation_id, user)
    if reservation.status == STATUS_CANCELLED:
        raise HTTPException(status.HTTP_409_CONFLICT, "La reserva ya estaba cancelada")
    if user.role != ROLE_ADMIN and datetime.combine(reservation.reservation_date, reservation.start_time) <= services.now():
        raise HTTPException(422, "No puedes cancelar una reserva que ya comenzó")
    reservation.status = STATUS_CANCELLED
    reservation.cancelled_at = services.now()
    db.commit()
    return to_out(reservation)
