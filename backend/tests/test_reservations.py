import os
import threading
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, time, timedelta
from decimal import Decimal

import pytest
from sqlalchemy.exc import IntegrityError

from app import services
from app.models import Reservation, User
from tests.conftest import login, next_weekday, reservation_payload

MONDAY = 0
SUNDAY = 6


def book(client, headers, court_id, day, start="10:00", end="11:00"):
    return client.post("/api/reservations", json=reservation_payload(court_id, day, start, end), headers=headers)


def test_create_reservation_freezes_rate(client, client_headers, courts):
    response = book(client, client_headers, courts["Cancha Central"], next_weekday(MONDAY), "10:00", "12:00")
    assert response.status_code == 201
    body = response.json()
    assert body["status"] == "CONFIRMED"
    assert (body["start_time"], body["end_time"]) == ("10:00", "12:00")
    assert body["hourly_rate_snapshot"] == 25.0
    assert body["total_amount"] == 50.0
    assert body["court_name"] == "Cancha Central" and body["user_name"] == "Cliente demo"


def test_rate_change_does_not_alter_existing_reservations(client, client_headers, admin_headers, courts):
    court_id = courts["Arena Norte"]
    reservation = book(client, client_headers, court_id, next_weekday(MONDAY)).json()
    court = client.get(f"/api/courts/{court_id}", headers=admin_headers).json()
    client.put(f"/api/courts/{court_id}", json={**court, "hourly_rate": 40}, headers=admin_headers)

    assert client.get(f"/api/reservations/{reservation['id']}", headers=client_headers).json()["hourly_rate_snapshot"] == 18.0
    new = book(client, client_headers, court_id, next_weekday(MONDAY), "12:00", "13:00").json()
    assert new["hourly_rate_snapshot"] == 40.0


@pytest.mark.parametrize("start,end", [("10:00", "11:00"), ("09:00", "11:00"), ("10:00", "12:00"), ("08:00", "13:00")])
def test_overlapping_reservations_are_rejected(client, client_headers, courts, start, end):
    court_id, day = courts["Cancha Central"], next_weekday(MONDAY)
    assert book(client, client_headers, court_id, day, "10:00", "11:00").status_code == 201
    response = book(client, client_headers, court_id, day, start, end)
    assert response.status_code == 409
    assert response.json()["detail"] == services.CONFLICT_DETAIL


def test_adjacent_slots_and_other_courts_are_allowed(client, client_headers, courts):
    day = next_weekday(MONDAY)
    assert book(client, client_headers, courts["Cancha Central"], day, "10:00", "11:00").status_code == 201
    assert book(client, client_headers, courts["Cancha Central"], day, "11:00", "12:00").status_code == 201
    assert book(client, client_headers, courts["Cancha Central"], day, "09:00", "10:00").status_code == 201
    assert book(client, client_headers, courts["Arena Norte"], day, "10:00", "11:00").status_code == 201


def test_reservation_validation(client, client_headers, courts):
    central, green = courts["Cancha Central"], courts["Court Green"]
    monday = next_weekday(MONDAY)
    cases = {
        "fecha pasada": book(client, client_headers, central, date.today() - timedelta(days=1)),
        "antes de abrir": book(client, client_headers, central, monday, "05:00", "06:00"),
        "después de cerrar": book(client, client_headers, central, monday, "21:00", "23:00"),
        "día cerrado": book(client, client_headers, green, next_weekday(SUNDAY)),
        "media hora": book(client, client_headers, central, monday, "10:30", "11:30"),
        "fin antes de inicio": book(client, client_headers, central, monday, "11:00", "10:00"),
    }
    assert {name: r.status_code for name, r in cases.items()} == dict.fromkeys(cases, 422)
    assert book(client, client_headers, 9999, monday).status_code == 404


def test_today_slot_that_already_started_is_rejected(client, client_headers, courts, monkeypatch):
    monday = next_weekday(MONDAY)
    monkeypatch.setattr(services, "now", lambda: datetime.combine(monday, time(10, 15)))
    assert book(client, client_headers, courts["Cancha Central"], monday, "10:00", "11:00").status_code == 422
    assert book(client, client_headers, courts["Cancha Central"], monday, "11:00", "12:00").status_code == 201


def test_inactive_court_cannot_be_booked(client, client_headers, admin_headers, courts):
    court_id = courts["Domo Sur"]
    client.delete(f"/api/courts/{court_id}", headers=admin_headers)
    assert book(client, client_headers, court_id, next_weekday(MONDAY)).status_code == 404


def test_clients_only_see_their_own_reservations(client, client_headers, admin_headers, courts):
    mine = book(client, client_headers, courts["Cancha Central"], next_weekday(MONDAY)).json()
    client.post("/api/auth/register", json={"full_name": "Otra Persona", "email": "otra@example.com", "password": "Segura123!"})
    other_headers = login(client, "otra@example.com", "Segura123!")
    book(client, other_headers, courts["Arena Norte"], next_weekday(MONDAY))

    assert [r["id"] for r in client.get("/api/reservations", headers=client_headers).json()] == [mine["id"]]
    assert client.get(f"/api/reservations/{mine['id']}", headers=other_headers).status_code == 404
    assert client.patch(f"/api/reservations/{mine['id']}/cancel", headers=other_headers).status_code == 404
    assert client.put(f"/api/reservations/{mine['id']}", json=reservation_payload(courts["Cancha Central"], next_weekday(MONDAY)), headers=other_headers).status_code == 404
    assert len(client.get("/api/reservations", headers=admin_headers).json()) == 2


def test_list_filters(client, client_headers, courts):
    first, second = next_weekday(MONDAY), next_weekday(MONDAY, weeks_ahead=2)
    a = book(client, client_headers, courts["Cancha Central"], first).json()
    b = book(client, client_headers, courts["Arena Norte"], second).json()
    client.patch(f"/api/reservations/{b['id']}/cancel", headers=client_headers)

    def ids(query):
        return [r["id"] for r in client.get(f"/api/reservations?{query}", headers=client_headers).json()]

    assert ids("") == [b["id"], a["id"]]  # más recientes primero
    assert ids("status=CONFIRMED") == [a["id"]]
    assert ids("status=CANCELLED") == [b["id"]]
    assert ids(f"court_id={courts['Arena Norte']}") == [b["id"]]
    assert ids(f"start_date={second}") == [b["id"]]
    assert ids(f"end_date={first}") == [a["id"]]


def test_update_reservation_recalculates_amount(client, client_headers, courts):
    day = next_weekday(MONDAY)
    reservation = book(client, client_headers, courts["Cancha Central"], day).json()
    # Puede moverse a una franja que se solapa con su propia franja original.
    response = client.put(f"/api/reservations/{reservation['id']}", json=reservation_payload(courts["Arena Norte"], day, "10:00", "13:00"), headers=client_headers)
    assert response.status_code == 200
    body = response.json()
    assert (body["court_name"], body["start_time"], body["end_time"]) == ("Arena Norte", "10:00", "13:00")
    assert body["hourly_rate_snapshot"] == 18.0 and body["total_amount"] == 54.0
    # La franja anterior queda libre.
    assert book(client, client_headers, courts["Cancha Central"], day).status_code == 201


def test_update_reservation_conflict(client, client_headers, courts):
    day = next_weekday(MONDAY)
    book(client, client_headers, courts["Cancha Central"], day, "12:00", "13:00")
    reservation = book(client, client_headers, courts["Cancha Central"], day, "10:00", "11:00").json()
    response = client.put(f"/api/reservations/{reservation['id']}", json=reservation_payload(courts["Cancha Central"], day, "11:00", "13:00"), headers=client_headers)
    assert response.status_code == 409


def test_cancel_frees_slot_and_is_not_repeatable(client, client_headers, courts):
    court_id, day = courts["Cancha Central"], next_weekday(MONDAY)
    reservation = book(client, client_headers, court_id, day).json()
    cancelled = client.patch(f"/api/reservations/{reservation['id']}/cancel", headers=client_headers)
    assert cancelled.status_code == 200
    assert cancelled.json()["status"] == "CANCELLED" and cancelled.json()["cancelled_at"]

    assert client.patch(f"/api/reservations/{reservation['id']}/cancel", headers=client_headers).status_code == 409
    assert client.put(f"/api/reservations/{reservation['id']}", json=reservation_payload(court_id, day), headers=client_headers).status_code == 409
    # El índice parcial solo aplica a CONFIRMED: la misma franja puede volver a reservarse.
    assert book(client, client_headers, court_id, day).status_code == 201


def test_client_cannot_cancel_started_reservation_but_admin_can(client, client_headers, admin_headers, courts, monkeypatch):
    monday = next_weekday(MONDAY)
    reservation = book(client, client_headers, courts["Cancha Central"], monday).json()
    monkeypatch.setattr(services, "now", lambda: datetime.combine(monday, time(10, 30)))
    assert client.patch(f"/api/reservations/{reservation['id']}/cancel", headers=client_headers).status_code == 422
    assert client.patch(f"/api/reservations/{reservation['id']}/cancel", headers=admin_headers).status_code == 200


def test_partial_unique_index_blocks_duplicate_confirmed_rows(db, courts):
    """Defensa en la base de datos aunque se salte la validación de la API (uq_active_court_slot)."""
    user = db.query(User).filter_by(email="demo@playgrid.com").one()
    day = next_weekday(MONDAY)

    def row(status):
        return Reservation(user_id=user.id, court_id=courts["Cancha Central"], reservation_date=day, start_time=time(10), end_time=time(11),
                           hourly_rate_snapshot=Decimal("25"), total_amount=Decimal("25"), status=status)

    db.add_all([row("CANCELLED"), row("CANCELLED"), row("CONFIRMED")])
    db.commit()
    db.add(row("CONFIRMED"))
    with pytest.raises(IntegrityError):
        db.commit()
    db.rollback()


def test_database_check_constraints(db, courts):
    user = db.query(User).filter_by(email="demo@playgrid.com").one()
    db.add(Reservation(user_id=user.id, court_id=courts["Cancha Central"], reservation_date=next_weekday(MONDAY), start_time=time(11), end_time=time(10),
                       hourly_rate_snapshot=Decimal("25"), total_amount=Decimal("25")))
    with pytest.raises(IntegrityError):
        db.commit()
    db.rollback()


def test_unique_index_violation_maps_to_409(client, client_headers, courts, monkeypatch):
    """Simula la carrera: la validación previa no ve la otra fila, pero el índice parcial la rechaza al COMMIT."""
    court_id, day = courts["Cancha Central"], next_weekday(MONDAY)
    assert book(client, client_headers, court_id, day).status_code == 201

    monkeypatch.setattr("app.routers.reservations.validate_slot", lambda *args, **kwargs: None)
    response = book(client, client_headers, court_id, day)
    assert response.status_code == 409


@pytest.mark.skipif(not os.environ["DATABASE_URL"].startswith("postgresql"), reason="Requiere PostgreSQL (TEST_DATABASE_URL)")
@pytest.mark.parametrize("ranges", [[("10:00", "11:00")] * 8, [("10:00", "12:00"), ("11:00", "12:00"), ("09:00", "12:00"), ("11:00", "13:00")] * 2])  # todas comparten 11:00–12:00
def test_concurrent_reservations_only_one_wins(courts, ranges):
    """Reservas simultáneas en sesiones/conexiones distintas: SELECT … FOR UPDATE + índice parcial dejan pasar solo una."""
    from fastapi import HTTPException

    from app.database import SessionLocal
    from app.routers.reservations import create_reservation
    from app.schemas import ReservationRequest

    court_id, day = courts["Cancha Central"], next_weekday(MONDAY)
    barrier = threading.Barrier(len(ranges))

    def attempt(start_end):
        with SessionLocal() as session:
            user = session.query(User).filter_by(email="demo@playgrid.com").one()
            payload = ReservationRequest(court_id=court_id, reservation_date=day, start_time=start_end[0], end_time=start_end[1])
            barrier.wait()
            try:
                create_reservation(payload, user, session)
                return 201
            except HTTPException as exc:
                return exc.status_code

    with ThreadPoolExecutor(max_workers=len(ranges)) as pool:
        results = list(pool.map(attempt, ranges))

    assert sorted(results) == [201] + [409] * (len(ranges) - 1)
    with SessionLocal() as session:
        confirmed = session.query(Reservation).filter_by(court_id=court_id, reservation_date=day, status="CONFIRMED").all()
    assert len(confirmed) == 1
