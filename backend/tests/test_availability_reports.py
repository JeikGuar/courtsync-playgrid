import csv
import io
from datetime import datetime, time, timedelta

from app import services
from tests.conftest import next_weekday, reservation_payload

MONDAY, SUNDAY = 0, 6


def test_weekly_availability_grid(client, client_headers, courts):
    court_id, monday = courts["Cancha Central"], next_weekday(MONDAY)
    client.post("/api/reservations", json=reservation_payload(court_id, monday, "10:00", "12:00"), headers=client_headers)

    response = client.get(f"/api/courts/{court_id}/availability?start_date={monday}&days=7", headers=client_headers)
    assert response.status_code == 200
    body = response.json()
    assert body["hourly_rate"] == 25.0
    assert [d["day_of_week"] for d in body["days"]] == list(range(7))

    first = body["days"][0]
    assert (first["open_time"], first["close_time"]) == ("06:00", "22:00")
    assert len(first["slots"]) == 16
    status = {s["start_time"]: s["status"] for s in first["slots"]}
    assert status["10:00"] == status["11:00"] == "booked"
    assert status["09:00"] == status["12:00"] == "available"
    assert body["days"][6]["slots"][0]["start_time"] == "08:00"  # domingo abre más tarde


def test_availability_marks_closed_days_and_past_slots(client, client_headers, courts, monkeypatch):
    green = courts["Court Green"]
    sunday = next_weekday(SUNDAY)
    day = client.get(f"/api/courts/{green}/availability?start_date={sunday}&days=1", headers=client_headers).json()["days"][0]
    assert day["slots"] == [] and day["open_time"] is None

    monday = next_weekday(MONDAY)
    monkeypatch.setattr(services, "now", lambda: datetime.combine(monday, time(12, 0)))
    slots = client.get(f"/api/courts/{green}/availability?start_date={monday}&days=1", headers=client_headers).json()["days"][0]["slots"]
    status = {s["start_time"]: s["status"] for s in slots}
    assert status["11:00"] == "past" and status["12:00"] == "past" and status["13:00"] == "available"


def test_availability_validates_days(client, client_headers, courts):
    assert client.get(f"/api/courts/{courts['Cancha Central']}/availability?days=60", headers=client_headers).status_code == 422


def make_reservations(client, headers, courts):
    """Dos reservas confirmadas (lunes) y una cancelada, en el mes del lunes elegido."""
    monday = next_weekday(MONDAY)
    central, padel = courts["Cancha Central"], courts["Arena Norte"]
    client.post("/api/reservations", json=reservation_payload(central, monday, "10:00", "12:00"), headers=headers)
    client.post("/api/reservations", json=reservation_payload(padel, monday, "18:00", "19:00"), headers=headers)
    cancelled = client.post("/api/reservations", json=reservation_payload(padel, monday, "20:00", "21:00"), headers=headers).json()
    client.patch(f"/api/reservations/{cancelled['id']}/cancel", headers=headers)
    return monday


def test_report_requires_admin(client, client_headers):
    assert client.get("/api/reports/summary", headers=client_headers).status_code == 403
    assert client.get("/api/reports/reservations.csv", headers=client_headers).status_code == 403


def test_report_summary_totals_and_occupancy(client, client_headers, admin_headers, courts):
    monday = make_reservations(client, client_headers, courts)
    report = client.get(f"/api/reports/summary?start_date={monday}&end_date={monday}", headers=admin_headers).json()

    assert report["total_reservations"] == 2
    assert report["cancelled_reservations"] == 1
    assert report["usage_hours"] == 3.0
    assert report["total_revenue"] == 68.0  # 2h × 25 + 1h × 18
    # Capacidad de un lunes: Central 16h + Norte 16h + Green 15h + Domo 14h = 61h
    assert report["available_hours"] == 61.0
    assert report["occupancy_rate"] == round(3 / 61, 4)

    central = next(c for c in report["courts"] if c["court"] == "Cancha Central")
    assert (central["reservations"], central["hours"], central["revenue"]) == (1, 2.0, 50.0)
    assert central["occupancy_rate"] == round(2 / 16, 4)
    assert report["by_day"] == [{"date": monday.isoformat(), "reservations": 2, "hours": 3.0, "revenue": 68.0}]
    assert report["by_weekday"][0]["reservations"] == 2 and report["by_weekday"][0]["label"] == "Lun"


def test_report_filters_by_court_and_sport(client, client_headers, admin_headers, courts):
    monday = make_reservations(client, client_headers, courts)
    base = f"/api/reports/summary?start_date={monday}&end_date={monday}"
    by_court = client.get(f"{base}&court_id={courts['Arena Norte']}", headers=admin_headers).json()
    assert by_court["total_reservations"] == 1 and by_court["total_revenue"] == 18.0
    assert [c["court"] for c in by_court["courts"]] == ["Arena Norte"]
    by_sport = client.get(f"{base}&sport_type=fútbol 5", headers=admin_headers).json()
    assert by_sport["total_reservations"] == 1 and by_sport["usage_hours"] == 2.0


def test_report_default_range_is_current_month_and_validates_range(client, admin_headers):
    report = client.get("/api/reports/summary", headers=admin_headers).json()
    start = datetime.fromisoformat(report["filters"]["start_date"]).date()
    end = datetime.fromisoformat(report["filters"]["end_date"]).date()
    assert start.day == 1 and (end + timedelta(days=1)).day == 1 and start.month == end.month
    assert client.get("/api/reports/summary?start_date=2026-12-10&end_date=2026-12-01", headers=admin_headers).status_code == 422
    assert client.get("/api/reports/summary?start_date=2026-01-01&end_date=2027-12-31", headers=admin_headers).status_code == 422


def test_csv_export(client, client_headers, admin_headers, courts):
    monday = make_reservations(client, client_headers, courts)
    response = client.get(f"/api/reports/reservations.csv?start_date={monday}&end_date={monday}", headers=admin_headers)
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/csv")
    assert f"playgrid-reservas_{monday}_{monday}.csv" in response.headers["content-disposition"]

    rows = list(csv.DictReader(io.StringIO(response.content.decode("utf-8-sig"))))
    assert len(rows) == 3  # incluye la cancelada, con su estado
    assert {r["estado"] for r in rows} == {"CONFIRMED", "CANCELLED"}
    first = rows[0]
    assert (first["cancha"], first["inicio"], first["fin"], first["horas"], first["total"]) == ("Cancha Central", "10:00", "12:00", "2.00", "50.00")
    assert first["correo"] == "demo@playgrid.com"
