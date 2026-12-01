from datetime import date
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.database import get_db
from app.models import ROLE_ADMIN, Court, CourtSchedule, User
from app.schemas import AvailabilityOut, CourtCreate, CourtOut, CourtUpdate, ScheduleOut, SchedulesReplace
from app.security import admin_user, current_user
from app.seed import default_schedules
from app.services import availability

router = APIRouter(prefix="/api/courts", tags=["courts"])


def get_court(db: Session, court_id: int, user: User) -> Court:
    court = db.scalars(select(Court).options(selectinload(Court.schedules)).where(Court.id == court_id)).first()
    if not court or (not court.is_active and user.role != ROLE_ADMIN):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Cancha no encontrada")
    return court


@router.get("", response_model=list[CourtOut])
def list_courts(
    sport_type: str | None = None,
    min_rate: float | None = Query(None, ge=0),
    max_rate: float | None = Query(None, ge=0),
    q: str | None = Query(None, description="Busca en nombre y descripción"),
    include_inactive: bool = Query(False, description="Solo administradores"),
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    query = select(Court).options(selectinload(Court.schedules)).order_by(Court.name)
    if not (include_inactive and user.role == ROLE_ADMIN):
        query = query.where(Court.is_active.is_(True))
    if sport_type:
        query = query.where(Court.sport_type.ilike(sport_type))
    if min_rate is not None:
        query = query.where(Court.hourly_rate >= min_rate)
    if max_rate is not None:
        query = query.where(Court.hourly_rate <= max_rate)
    if q:
        pattern = f"%{q}%"
        query = query.where(Court.name.ilike(pattern) | Court.description.ilike(pattern))
    return db.scalars(query).all()


@router.get("/sports", response_model=list[str])
def list_sports(_: User = Depends(current_user), db: Session = Depends(get_db)):
    return db.scalars(select(Court.sport_type).where(Court.is_active.is_(True)).distinct().order_by(Court.sport_type)).all()


@router.get("/{court_id}", response_model=CourtOut)
def read_court(court_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    return get_court(db, court_id, user)


@router.get("/{court_id}/availability", response_model=AvailabilityOut)
def court_availability(
    court_id: int,
    start_date: date | None = Query(None, description="Por defecto, hoy"),
    days: int = Query(7, ge=1, le=31),
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    return availability(db, get_court(db, court_id, user), start_date or date.today(), days)


@router.post("", response_model=CourtOut, status_code=status.HTTP_201_CREATED)
def create_court(payload: CourtCreate, _: User = Depends(admin_user), db: Session = Depends(get_db)):
    data = payload.model_dump(exclude={"schedules", "hourly_rate"})
    court = Court(**data, hourly_rate=Decimal(str(payload.hourly_rate)))
    court.schedules = (
        [CourtSchedule(**s.model_dump()) for s in payload.schedules] if payload.schedules is not None else default_schedules()
    )
    db.add(court)
    db.commit()
    db.refresh(court)
    return court


@router.put("/{court_id}", response_model=CourtOut)
def update_court(court_id: int, payload: CourtUpdate, admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    court = get_court(db, court_id, admin)
    for field, value in payload.model_dump(exclude={"hourly_rate"}).items():
        setattr(court, field, value)
    # Cambiar la tarifa no altera reservas existentes: cada una guarda su hourly_rate_snapshot.
    court.hourly_rate = Decimal(str(payload.hourly_rate))
    db.commit()
    db.refresh(court)
    return court


@router.delete("/{court_id}")
def deactivate_court(court_id: int, admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    court = get_court(db, court_id, admin)
    court.is_active = False
    db.commit()
    return {"message": "Cancha desactivada", "id": court.id}


@router.get("/{court_id}/schedules", response_model=list[ScheduleOut])
def list_schedules(court_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    return get_court(db, court_id, user).schedules


@router.put("/{court_id}/schedules", response_model=list[ScheduleOut])
def replace_schedules(court_id: int, payload: SchedulesReplace, admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    """Reemplaza el horario semanal completo. Los días omitidos quedan cerrados."""
    court = get_court(db, court_id, admin)
    court.schedules.clear()
    db.flush()  # elimina primero las filas antiguas para no chocar con UNIQUE(court_id, day_of_week)
    court.schedules.extend(CourtSchedule(**s.model_dump()) for s in payload.schedules)
    db.commit()
    db.refresh(court)
    return court.schedules
