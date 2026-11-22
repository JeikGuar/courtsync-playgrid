from datetime import date, timedelta

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def auth(email="demo@playgrid.com", password="Demo123!"):
    response = client.post("/api/auth/login", data={"username": email, "password": password})
    return response.json()["access_token"]


def test_health_and_login():
    assert client.get("/api/health").json()["database"] == "in-memory"
    assert client.post("/api/auth/login", data={"username": "demo@playgrid.com", "password": "Demo123!"}).status_code == 200


def test_booking_conflict_is_rejected():
    headers = {"Authorization": f"Bearer {auth()}"}
    payload = {"court_id": "court-1", "booking_date": str(date.today() + timedelta(days=10)), "start_time": "10:00", "end_time": "11:00"}
    first = client.post("/api/bookings", json=payload, headers=headers)
    assert first.status_code == 201
    assert client.post("/api/bookings", json=payload, headers=headers).status_code == 409


def test_admin_can_create_court_and_report():
    headers = {"Authorization": f"Bearer {auth('admin@playgrid.com', 'Admin123!')}"}
    assert client.post("/api/courts", json={"name": "Cancha Test", "sport": "Vóley", "price_per_hour": 12}, headers=headers).status_code == 201
    assert client.get("/api/reports/summary", headers=headers).status_code == 200


def test_booking_can_be_updated_and_report_filters_usage():
    headers = {"Authorization": f"Bearer {auth()}"}
    booking_date = date.today() + timedelta(days=11)
    payload = {"court_id": "court-2", "booking_date": str(booking_date), "start_time": "10:00", "end_time": "11:00"}
    booking = client.post("/api/bookings", json=payload, headers=headers).json()
    updated = {**payload, "start_time": "12:00", "end_time": "14:00"}
    response = client.put(f"/api/bookings/{booking['id']}", json=updated, headers=headers)
    assert response.status_code == 200
    assert response.json()["price"] == 36
    admin_headers = {"Authorization": f"Bearer {auth('admin@playgrid.com', 'Admin123!')}"}
    report = client.get(f"/api/reports/summary?start_date={booking_date}&end_date={booking_date}&court_id=court-2", headers=admin_headers)
    assert report.status_code == 200
    assert report.json()["usage_hours"] >= 2


def test_availability_exposes_weekly_schedule():
    headers = {"Authorization": f"Bearer {auth()}"}
    booking_date = date.today() + timedelta(days=12)
    response = client.get(f"/api/availability?court_id=court-1&booking_date={booking_date}", headers=headers)
    assert response.status_code == 200
    assert "scheduled_slots" in response.json()
    assert "available_slots" in response.json()
