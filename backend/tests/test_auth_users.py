from sqlalchemy import func, select

from app.models import User
from app.seed import seed_demo_data
from tests.conftest import ADMIN, CLIENT, login


def test_health_reports_database(client):
    body = client.get("/api/health").json()
    assert body["status"] == "ok"
    assert body["database"] in {"sqlite", "postgresql"}


def test_login_returns_token_and_user(client):
    response = client.post("/api/auth/login", data={"username": CLIENT[0], "password": CLIENT[1]})
    assert response.status_code == 200
    body = response.json()
    assert body["token_type"] == "bearer"
    assert body["user"]["role"] == "cliente"
    assert "password_hash" not in body["user"]


def test_login_is_case_insensitive_and_rejects_bad_password(client):
    assert client.post("/api/auth/login", data={"username": "DEMO@PlayGrid.com", "password": CLIENT[1]}).status_code == 200
    assert client.post("/api/auth/login", data={"username": CLIENT[0], "password": "incorrecta"}).status_code == 401


def test_register_always_creates_client_and_rejects_duplicates(client):
    payload = {"full_name": "Ana Pérez", "email": "Ana@Example.com", "password": "Segura123!"}
    response = client.post("/api/auth/register", json=payload)
    assert response.status_code == 201
    assert response.json()["user"] == {**response.json()["user"], "email": "ana@example.com", "role": "cliente"}
    assert client.post("/api/auth/register", json={**payload, "email": "ana@example.com"}).status_code == 409


def test_register_validates_input(client):
    assert client.post("/api/auth/register", json={"full_name": "A", "email": "no-es-correo", "password": "corta"}).status_code == 422


def test_me_requires_valid_token(client, client_headers):
    assert client.get("/api/auth/me", headers=client_headers).json()["email"] == CLIENT[0]
    assert client.get("/api/auth/me").status_code == 401
    assert client.get("/api/auth/me", headers={"Authorization": "Bearer basura"}).status_code == 401


def test_admin_manages_users_and_inactive_users_cannot_log_in(client, admin_headers, client_headers):
    assert client.get("/api/users", headers=client_headers).status_code == 403
    users = client.get("/api/users", headers=admin_headers).json()
    demo = next(u for u in users if u["email"] == CLIENT[0])

    response = client.patch(f"/api/users/{demo['id']}", json={"is_active": False}, headers=admin_headers)
    assert response.status_code == 200 and response.json()["is_active"] is False
    assert client.post("/api/auth/login", data={"username": CLIENT[0], "password": CLIENT[1]}).status_code == 403
    assert client.get("/api/auth/me", headers=client_headers).status_code == 401  # su token deja de servir


def test_admin_cannot_demote_or_deactivate_self(client, admin_headers):
    me = client.get("/api/auth/me", headers=admin_headers).json()
    assert client.patch(f"/api/users/{me['id']}", json={"is_active": False}, headers=admin_headers).status_code == 409
    assert client.patch(f"/api/users/{me['id']}", json={"role": "cliente"}, headers=admin_headers).status_code == 409


def test_promoted_user_gets_admin_access(client, admin_headers):
    token = client.post("/api/auth/register", json={"full_name": "Nuevo Admin", "email": "nuevo@playgrid.com", "password": "Segura123!"}).json()
    client.patch(f"/api/users/{token['user']['id']}", json={"role": "administrador"}, headers=admin_headers)
    headers = login(client, "nuevo@playgrid.com", "Segura123!")
    assert client.get("/api/reports/summary", headers=headers).status_code == 200


def test_seed_is_idempotent(db):
    seed_demo_data(db)
    seed_demo_data(db)
    assert db.scalar(select(func.count()).select_from(User)) == 2
    assert {ADMIN[0], CLIENT[0]} == set(db.scalars(select(User.email)))
