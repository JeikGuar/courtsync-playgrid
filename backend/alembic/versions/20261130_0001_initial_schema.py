"""Esquema inicial PlayGrid (DDL de referencia, artefacto técnico HU06)

Revision ID: 0001
Revises:
Create Date: 2026-11-30
"""
from alembic import op
import sqlalchemy as sa

revision = "0001"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("email", sa.String(150), nullable=False, unique=True),
        sa.Column("full_name", sa.String(120), nullable=False),
        sa.Column("password_hash", sa.String(255), nullable=False),
        sa.Column("role", sa.String(20), nullable=False),
        sa.Column("is_active", sa.Boolean, nullable=False, server_default=sa.text("true")),
        sa.Column("created_at", sa.DateTime, nullable=False, server_default=sa.func.current_timestamp()),
        sa.CheckConstraint("role IN ('cliente', 'administrador')", name="ck_users_role"),
    )
    op.create_table(
        "courts",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("name", sa.String(100), nullable=False),
        sa.Column("sport_type", sa.String(60), nullable=False),
        sa.Column("description", sa.Text),
        sa.Column("hourly_rate", sa.Numeric(10, 2), nullable=False),
        sa.Column("is_active", sa.Boolean, nullable=False, server_default=sa.text("true")),
        sa.Column("created_at", sa.DateTime, nullable=False, server_default=sa.func.current_timestamp()),
        sa.CheckConstraint("hourly_rate > 0", name="ck_courts_hourly_rate"),
    )
    op.create_table(
        "court_schedules",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("court_id", sa.Integer, sa.ForeignKey("courts.id", ondelete="CASCADE"), nullable=False),
        sa.Column("day_of_week", sa.SmallInteger, nullable=False),
        sa.Column("open_time", sa.Time, nullable=False),
        sa.Column("close_time", sa.Time, nullable=False),
        sa.CheckConstraint("day_of_week BETWEEN 0 AND 6", name="ck_court_schedules_day"),
        sa.CheckConstraint("open_time < close_time", name="ck_court_schedules_times"),
        sa.UniqueConstraint("court_id", "day_of_week", name="uq_court_schedules_court_day"),
    )
    op.create_table(
        "reservations",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("user_id", sa.Integer, sa.ForeignKey("users.id"), nullable=False),
        sa.Column("court_id", sa.Integer, sa.ForeignKey("courts.id"), nullable=False),
        sa.Column("reservation_date", sa.Date, nullable=False),
        sa.Column("start_time", sa.Time, nullable=False),
        sa.Column("end_time", sa.Time, nullable=False),
        sa.Column("hourly_rate_snapshot", sa.Numeric(10, 2), nullable=False),
        sa.Column("total_amount", sa.Numeric(10, 2), nullable=False),
        sa.Column("status", sa.String(20), nullable=False, server_default=sa.text("'CONFIRMED'")),
        sa.Column("created_at", sa.DateTime, nullable=False, server_default=sa.func.current_timestamp()),
        sa.Column("cancelled_at", sa.DateTime, nullable=True),
        sa.CheckConstraint("hourly_rate_snapshot > 0", name="ck_reservations_rate"),
        sa.CheckConstraint("total_amount > 0", name="ck_reservations_total"),
        sa.CheckConstraint("status IN ('CONFIRMED', 'CANCELLED')", name="ck_reservations_status"),
        sa.CheckConstraint("start_time < end_time", name="ck_reservations_times"),
    )
    op.create_index(
        "uq_active_court_slot", "reservations", ["court_id", "reservation_date", "start_time"], unique=True,
        postgresql_where=sa.text("status = 'CONFIRMED'"), sqlite_where=sa.text("status = 'CONFIRMED'"),
    )


def downgrade() -> None:
    op.drop_index("uq_active_court_slot", table_name="reservations")
    op.drop_table("reservations")
    op.drop_table("court_schedules")
    op.drop_table("courts")
    op.drop_table("users")
