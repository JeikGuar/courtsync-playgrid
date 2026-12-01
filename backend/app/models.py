"""Modelos ORM alineados con el DDL de referencia del artefacto técnico HU06."""
from datetime import date, datetime, time
from decimal import Decimal

from sqlalchemy import Boolean, CheckConstraint, Date, DateTime, ForeignKey, Index, Integer, Numeric, SmallInteger, String, Text, Time, UniqueConstraint, func, text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base

ROLE_CLIENT = "cliente"
ROLE_ADMIN = "administrador"
STATUS_CONFIRMED = "CONFIRMED"
STATUS_CANCELLED = "CANCELLED"


class User(Base):
    __tablename__ = "users"
    __table_args__ = (CheckConstraint("role IN ('cliente', 'administrador')", name="ck_users_role"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    email: Mapped[str] = mapped_column(String(150), nullable=False, unique=True)
    full_name: Mapped[str] = mapped_column(String(120), nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[str] = mapped_column(String(20), nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, server_default=text("true"))
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, server_default=func.current_timestamp())

    reservations: Mapped[list["Reservation"]] = relationship(back_populates="user")


class Court(Base):
    __tablename__ = "courts"
    __table_args__ = (CheckConstraint("hourly_rate > 0", name="ck_courts_hourly_rate"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    sport_type: Mapped[str] = mapped_column(String(60), nullable=False)
    description: Mapped[str | None] = mapped_column(Text)
    hourly_rate: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, server_default=text("true"))
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, server_default=func.current_timestamp())

    schedules: Mapped[list["CourtSchedule"]] = relationship(back_populates="court", cascade="all, delete-orphan", passive_deletes=True, order_by="CourtSchedule.day_of_week")
    reservations: Mapped[list["Reservation"]] = relationship(back_populates="court")


class CourtSchedule(Base):
    """Horario de un día de la semana. day_of_week: 0 = lunes … 6 = domingo (date.weekday())."""

    __tablename__ = "court_schedules"
    __table_args__ = (
        CheckConstraint("day_of_week BETWEEN 0 AND 6", name="ck_court_schedules_day"),
        CheckConstraint("open_time < close_time", name="ck_court_schedules_times"),
        UniqueConstraint("court_id", "day_of_week", name="uq_court_schedules_court_day"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    court_id: Mapped[int] = mapped_column(ForeignKey("courts.id", ondelete="CASCADE"), nullable=False)
    day_of_week: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    open_time: Mapped[time] = mapped_column(Time, nullable=False)
    close_time: Mapped[time] = mapped_column(Time, nullable=False)

    court: Mapped[Court] = relationship(back_populates="schedules")


class Reservation(Base):
    __tablename__ = "reservations"
    __table_args__ = (
        CheckConstraint("hourly_rate_snapshot > 0", name="ck_reservations_rate"),
        CheckConstraint("total_amount > 0", name="ck_reservations_total"),
        CheckConstraint("status IN ('CONFIRMED', 'CANCELLED')", name="ck_reservations_status"),
        CheckConstraint("start_time < end_time", name="ck_reservations_times"),
        Index(
            "uq_active_court_slot", "court_id", "reservation_date", "start_time", unique=True,
            postgresql_where=text("status = 'CONFIRMED'"), sqlite_where=text("status = 'CONFIRMED'"),
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False)
    court_id: Mapped[int] = mapped_column(ForeignKey("courts.id"), nullable=False)
    reservation_date: Mapped[date] = mapped_column(Date, nullable=False)
    start_time: Mapped[time] = mapped_column(Time, nullable=False)
    end_time: Mapped[time] = mapped_column(Time, nullable=False)
    hourly_rate_snapshot: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    total_amount: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default=STATUS_CONFIRMED, server_default=text("'CONFIRMED'"))
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, server_default=func.current_timestamp())
    cancelled_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)

    user: Mapped[User] = relationship(back_populates="reservations")
    court: Mapped[Court] = relationship(back_populates="reservations")
