import csv
import io
from calendar import monthrange
from dataclasses import dataclass
from datetime import date, timedelta
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload, selectinload

from app.database import get_db
from app.models import STATUS_CANCELLED, STATUS_CONFIRMED, Court, Reservation, User
from app.schemas import ReportSummary
from app.security import admin_user
from app.services import hours_between, money

router = APIRouter(prefix="/api/reports", tags=["reports"])
WEEKDAY_NAMES = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"]
MAX_RANGE_DAYS = 366


@dataclass
class ReportFilters:
    start_date: date
    end_date: date
    court_id: int | None
    sport_type: str | None


def report_filters(
    start_date: date | None = Query(None, description="Por defecto, primer día del mes actual"),
    end_date: date | None = Query(None, description="Por defecto, último día del mes actual"),
    court_id: int | None = None,
    sport_type: str | None = None,
) -> ReportFilters:
    today = date.today()
    start = start_date or today.replace(day=1)
    end = end_date or start.replace(day=monthrange(start.year, start.month)[1])
    if start > end:
        raise HTTPException(422, "start_date debe ser anterior o igual a end_date")
    if (end - start).days >= MAX_RANGE_DAYS:
        raise HTTPException(422, f"El rango máximo es de {MAX_RANGE_DAYS} días")
    return ReportFilters(start, end, court_id, sport_type)


def filtered_reservations(db: Session, f: ReportFilters) -> list[Reservation]:
    query = (
        select(Reservation)
        .join(Reservation.court)
        .options(joinedload(Reservation.court), joinedload(Reservation.user))
        .where(Reservation.reservation_date.between(f.start_date, f.end_date))
        .order_by(Reservation.reservation_date, Reservation.start_time)
    )
    if f.court_id is not None:
        query = query.where(Reservation.court_id == f.court_id)
    if f.sport_type:
        query = query.where(Court.sport_type.ilike(f.sport_type))
    return list(db.scalars(query).unique())


def scheduled_hours(court: Court, start: date, end: date) -> Decimal:
    by_day = {s.day_of_week: hours_between(s.open_time, s.close_time) for s in court.schedules}
    return sum((by_day.get((start + timedelta(days=i)).weekday(), Decimal(0)) for i in range((end - start).days + 1)), Decimal(0))


def ratio(part: Decimal, whole: Decimal) -> float:
    return round(float(part / whole), 4) if whole else 0.0


@router.get("/summary", response_model=ReportSummary)
def report_summary(f: ReportFilters = Depends(report_filters), _: User = Depends(admin_user), db: Session = Depends(get_db)):
    reservations = filtered_reservations(db, f)
    confirmed = [r for r in reservations if r.status == STATUS_CONFIRMED]

    court_query = select(Court).options(selectinload(Court.schedules)).order_by(Court.name)
    if f.court_id is not None:
        court_query = court_query.where(Court.id == f.court_id)
    if f.sport_type:
        court_query = court_query.where(Court.sport_type.ilike(f.sport_type))
    used_court_ids = {r.court_id for r in confirmed}
    courts = [c for c in db.scalars(court_query) if c.is_active or c.id in used_court_ids]

    per_court = {c.id: {"court_id": c.id, "court": c.name, "sport_type": c.sport_type, "reservations": 0, "hours": Decimal(0), "revenue": Decimal(0), "capacity": scheduled_hours(c, f.start_date, f.end_date)} for c in courts}
    per_day = {f.start_date + timedelta(days=i): {"reservations": 0, "hours": Decimal(0), "revenue": Decimal(0)} for i in range((f.end_date - f.start_date).days + 1)}
    per_weekday = [{"day_of_week": i, "label": WEEKDAY_NAMES[i], "reservations": 0, "hours": Decimal(0), "revenue": Decimal(0)} for i in range(7)]

    for r in confirmed:
        hours = hours_between(r.start_time, r.end_time)
        for bucket in (per_court.get(r.court_id), per_day[r.reservation_date], per_weekday[r.reservation_date.weekday()]):
            if bucket is not None:
                bucket["reservations"] += 1
                bucket["hours"] += hours
                bucket["revenue"] += r.total_amount

    usage = sum((b["hours"] for b in per_day.values()), Decimal(0))
    capacity = sum((c["capacity"] for c in per_court.values()), Decimal(0))
    return {
        "filters": {"start_date": f.start_date, "end_date": f.end_date, "court_id": f.court_id, "sport_type": f.sport_type},
        "total_reservations": len(confirmed),
        "cancelled_reservations": sum(1 for r in reservations if r.status == STATUS_CANCELLED),
        "usage_hours": float(usage),
        "available_hours": float(capacity),
        "occupancy_rate": ratio(usage, capacity),
        "total_revenue": money(sum((r.total_amount for r in confirmed), Decimal(0))),
        "courts": [
            {**{k: v for k, v in c.items() if k != "capacity"}, "hours": float(c["hours"]), "occupancy_rate": ratio(c["hours"], c["capacity"])}
            for c in per_court.values()
        ],
        "by_day": [{"date": d, **v, "hours": float(v["hours"])} for d, v in per_day.items()],
        "by_weekday": [{**w, "hours": float(w["hours"]), "revenue": float(w["revenue"])} for w in per_weekday],
    }


CSV_HEADER = ["id", "fecha", "inicio", "fin", "horas", "cancha", "deporte", "cliente", "correo", "tarifa_hora", "total", "estado", "creada", "cancelada"]


@router.get("/reservations.csv")
def export_reservations_csv(f: ReportFilters = Depends(report_filters), _: User = Depends(admin_user), db: Session = Depends(get_db)):
    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(CSV_HEADER)
    for r in filtered_reservations(db, f):
        writer.writerow([
            r.id, r.reservation_date.isoformat(), f"{r.start_time:%H:%M}", f"{r.end_time:%H:%M}", f"{hours_between(r.start_time, r.end_time):.2f}",
            r.court.name, r.court.sport_type, r.user.full_name, r.user.email, f"{r.hourly_rate_snapshot:.2f}", f"{r.total_amount:.2f}",
            r.status, r.created_at.isoformat(timespec="seconds"), r.cancelled_at.isoformat(timespec="seconds") if r.cancelled_at else "",
        ])
    filename = f"playgrid-reservas_{f.start_date}_{f.end_date}.csv"
    # BOM UTF-8 para que Excel muestre bien tildes y eñes.
    return Response(content="﻿" + buffer.getvalue(), media_type="text/csv; charset=utf-8", headers={"Content-Disposition": f'attachment; filename="{filename}"'})
