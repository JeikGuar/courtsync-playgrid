from tests.conftest import next_weekday, reservation_payload

NEW_COURT = {"name": "Cancha Test", "sport_type": "Vóley", "description": "Arena de playa", "hourly_rate": 12.5}


def test_seed_courts_include_weekly_schedules(client, client_headers):
    courts = client.get("/api/courts", headers=client_headers).json()
    assert len(courts) == 4
    central = next(c for c in courts if c["name"] == "Cancha Central")
    assert central["hourly_rate"] == 25.0
    assert len(central["schedules"]) == 7
    assert central["schedules"][0] == {**central["schedules"][0], "day_of_week": 0, "open_time": "06:00", "close_time": "22:00"}
    green = next(c for c in courts if c["name"] == "Court Green")
    assert 6 not in {s["day_of_week"] for s in green["schedules"]}  # cerrada los domingos


def test_court_filters(client, client_headers):
    def names(query):
        return {c["name"] for c in client.get(f"/api/courts?{query}", headers=client_headers).json()}

    assert names("sport_type=pádel") == {"Arena Norte"}
    assert names("max_rate=20") == {"Arena Norte", "Court Green"}
    assert names("min_rate=21&max_rate=30") == {"Cancha Central", "Domo Sur"}
    assert names("q=cubierta") == {"Cancha Central"}
    sports = client.get("/api/courts/sports", headers=client_headers).json()
    assert sports == sorted(sports) and "Tenis" in sports


def test_courts_require_authentication(client):
    assert client.get("/api/courts").status_code == 401


def test_client_cannot_manage_courts(client, client_headers, courts):
    court_id = courts["Cancha Central"]
    assert client.post("/api/courts", json=NEW_COURT, headers=client_headers).status_code == 403
    assert client.put(f"/api/courts/{court_id}", json=NEW_COURT, headers=client_headers).status_code == 403
    assert client.delete(f"/api/courts/{court_id}", headers=client_headers).status_code == 403
    assert client.put(f"/api/courts/{court_id}/schedules", json={"schedules": []}, headers=client_headers).status_code == 403


def test_admin_creates_court_with_default_or_custom_schedule(client, admin_headers):
    default = client.post("/api/courts", json=NEW_COURT, headers=admin_headers)
    assert default.status_code == 201
    assert default.json()["hourly_rate"] == 12.5
    assert [s["day_of_week"] for s in default.json()["schedules"]] == list(range(7))

    custom = client.post("/api/courts", json={**NEW_COURT, "schedules": [{"day_of_week": 5, "open_time": "09:00", "close_time": "13:00"}]}, headers=admin_headers)
    assert custom.status_code == 201
    assert custom.json()["schedules"] == [{**custom.json()["schedules"][0], "day_of_week": 5, "open_time": "09:00", "close_time": "13:00"}]


def test_court_validation(client, admin_headers):
    def status(payload):
        return client.post("/api/courts", json=payload, headers=admin_headers).status_code

    assert status({**NEW_COURT, "hourly_rate": 0}) == 422
    assert status({**NEW_COURT, "schedules": [{"day_of_week": 1, "open_time": "18:00", "close_time": "08:00"}]}) == 422
    assert status({**NEW_COURT, "schedules": [{"day_of_week": 7, "open_time": "08:00", "close_time": "18:00"}]}) == 422
    assert status({**NEW_COURT, "schedules": [{"day_of_week": 1, "open_time": "08:30", "close_time": "18:00"}]}) == 422
    duplicated = [{"day_of_week": 1, "open_time": "08:00", "close_time": "12:00"}, {"day_of_week": 1, "open_time": "14:00", "close_time": "18:00"}]
    assert status({**NEW_COURT, "schedules": duplicated}) == 422


def test_admin_updates_and_deactivates_court(client, admin_headers, client_headers, courts):
    court_id = courts["Arena Norte"]
    updated = client.put(f"/api/courts/{court_id}", json={**NEW_COURT, "name": "Arena Norte VIP", "hourly_rate": 30}, headers=admin_headers)
    assert updated.status_code == 200 and updated.json()["name"] == "Arena Norte VIP"
    assert len(updated.json()["schedules"]) == 7  # actualizar datos no toca los horarios

    assert client.delete(f"/api/courts/{court_id}", headers=admin_headers).status_code == 200
    assert court_id not in {c["id"] for c in client.get("/api/courts", headers=client_headers).json()}
    assert client.get(f"/api/courts/{court_id}", headers=client_headers).status_code == 404
    assert court_id not in {c["id"] for c in client.get("/api/courts?include_inactive=true", headers=client_headers).json()}
    assert court_id in {c["id"] for c in client.get("/api/courts?include_inactive=true", headers=admin_headers).json()}

    reactivated = client.put(f"/api/courts/{court_id}", json={**NEW_COURT, "is_active": True}, headers=admin_headers)
    assert reactivated.json()["is_active"] is True


def test_admin_replaces_weekly_schedule(client, admin_headers, client_headers, courts):
    court_id = courts["Cancha Central"]
    schedules = [{"day_of_week": 0, "open_time": "08:00", "close_time": "12:00"}, {"day_of_week": 6, "open_time": "10:00", "close_time": "14:00"}]
    response = client.put(f"/api/courts/{court_id}/schedules", json={"schedules": schedules}, headers=admin_headers)
    assert response.status_code == 200
    assert [(s["day_of_week"], s["open_time"], s["close_time"]) for s in response.json()] == [(0, "08:00", "12:00"), (6, "10:00", "14:00")]
    assert len(client.get(f"/api/courts/{court_id}/schedules", headers=client_headers).json()) == 2

    # El nuevo horario se aplica a las reservas: martes cerrado, lunes 13:00 fuera de horario.
    tuesday, monday = next_weekday(1), next_weekday(0)
    assert client.post("/api/reservations", json=reservation_payload(court_id, tuesday), headers=client_headers).status_code == 422
    assert client.post("/api/reservations", json=reservation_payload(court_id, monday, "12:00", "13:00"), headers=client_headers).status_code == 422
    assert client.post("/api/reservations", json=reservation_payload(court_id, monday, "11:00", "12:00"), headers=client_headers).status_code == 201


def test_unknown_court_returns_404(client, admin_headers):
    assert client.get("/api/courts/9999", headers=admin_headers).status_code == 404
    assert client.put("/api/courts/9999", json=NEW_COURT, headers=admin_headers).status_code == 404
