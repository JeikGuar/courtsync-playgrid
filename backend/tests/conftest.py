"""Fixtures de pruebas.

Por defecto se usa SQLite en memoria (admite el índice único parcial uq_active_court_slot).
Para correr la misma suite contra PostgreSQL: TEST_DATABASE_URL=postgresql+psycopg://... pytest
"""
import os
from datetime import date, timedelta

os.environ["DATABASE_URL"] = os.getenv("TEST_DATABASE_URL", "sqlite+pysqlite:///:memory:")
os.environ["SEED_DEMO_DATA"] = "false"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import select  # noqa: E402

from app import models  # noqa: E402,F401
from app.database import Base, SessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.models import Court  # noqa: E402
from app.seed import seed_demo_data  # noqa: E402

ADMIN = ("admin@playgrid.com", "Admin123!")
CLIENT = ("demo@playgrid.com", "Demo123!")


@pytest.fixture(autouse=True)
def fresh_db():
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    with SessionLocal() as db:
        seed_demo_data(db)
    yield
    Base.metadata.drop_all(engine)


@pytest.fixture
def db():
    with SessionLocal() as session:
        yield session


@pytest.fixture
def client():
    with TestClient(app) as test_client:
        yield test_client


def login(client: TestClient, email: str, password: str) -> dict:
    response = client.post("/api/auth/login", data={"username": email, "password": password})
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


@pytest.fixture
def admin_headers(client):
    return login(client, *ADMIN)


@pytest.fixture
def client_headers(client):
    return login(client, *CLIENT)


@pytest.fixture
def courts(db) -> dict[str, int]:
    """Nombre de cancha → id de las canchas semilla."""
    return {c.name: c.id for c in db.scalars(select(Court))}


def next_weekday(weekday: int, weeks_ahead: int = 1) -> date:
    """Fecha futura con el día de semana pedido (0 = lunes), al menos `weeks_ahead` semanas adelante."""
    today = date.today()
    return today + timedelta(days=(weekday - today.weekday()) % 7 + 7 * weeks_ahead)


def reservation_payload(court_id: int, day: date, start: str = "10:00", end: str = "11:00") -> dict:
    return {"court_id": court_id, "reservation_date": day.isoformat(), "start_time": start, "end_time": end}
