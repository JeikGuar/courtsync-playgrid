# Backend con PostgreSQL + Alembic

Implementa el modelo ER y el DDL del artefacto técnico HU06 ([Modelo_ER_PlayGrid.pdf](Modelo_ER_PlayGrid.pdf)) y reemplaza el `MemoryStore` del Sprint 1–2.

## Estructura

| Archivo | Responsabilidad |
|---|---|
| `app/config.py` | Variables de entorno (`DATABASE_URL`, `SECRET_KEY`, `SEED_DEMO_DATA`, `CORS_ORIGINS`) |
| `app/database.py` | Engine, sesión por petición (`get_db`) |
| `app/models.py` | Tablas `users`, `courts`, `court_schedules`, `reservations` |
| `app/schemas.py` | Contratos Pydantic de entrada/salida |
| `app/security.py` | Hash de contraseñas, JWT, dependencias de rol |
| `app/services.py` | Disponibilidad, validación de franjas, tarifa congelada, manejo de concurrencia |
| `app/seed.py` | Datos demo idempotentes |
| `app/routers/` | `auth`, `courts`, `reservations`, `reports`, `users` |
| `alembic/versions/20261130_0001_initial_schema.py` | Migración inicial, idéntica al DDL de referencia |

## Decisiones

- **Fidelidad al DDL:** ids `SERIAL`, roles `cliente`/`administrador`, estados `CONFIRMED`/`CANCELLED`, todos los `CHECK`, `UNIQUE(court_id, day_of_week)` y el índice parcial `uq_active_court_slot`. Se puede verificar con `alembic upgrade head --sql`.
- **`day_of_week`:** `0 = lunes … 6 = domingo` (igual que `date.weekday()` de Python). El DDL no lo fijaba.
- **Franjas por hora en punto:** las reservas empiezan y terminan en `HH:00` y pueden durar varias horas.
- **Concurrencia (CU-07):** cada reserva se procesa así:
  1. Se abre una transacción.
  2. Se ejecuta `SELECT … FOR UPDATE` sobre la fila de la cancha, lo que serializa las reservas de esa cancha.
  3. Se valida el horario y que no haya solapes.
  4. Se ejecuta el `INSERT` y luego el `COMMIT`.

  Si el índice `uq_active_court_slot` rechaza la fila, se hace `ROLLBACK` y se responde **409**. El índice solo detecta el mismo inicio; los solapes parciales (p. ej. 10–12 vs 11–12) los detecta la validación protegida por el bloqueo.
- **Tarifa histórica:** `hourly_rate_snapshot` y `total_amount` se calculan al crear o editar la reserva. Cambiar la tarifa de la cancha no altera las reservas existentes.
- **Semilla:** si `SEED_DEMO_DATA=true`, al arrancar se cargan los 2 usuarios demo y 4 canchas con horario semanal, solo si las tablas están vacías.

## API (`/docs` para el detalle interactivo)

| Método | Ruta | Rol | Descripción |
|---|---|---|---|
| GET | `/api/health` | — | Estado y motor de BD (503 si no responde) |
| POST | `/api/auth/register` | — | Registro (siempre `cliente`) |
| POST | `/api/auth/login` | — | Formulario OAuth2 → JWT + usuario |
| GET | `/api/auth/me` | autenticado | Usuario actual |
| GET | `/api/courts` | autenticado | Filtros `sport_type`, `min_rate`, `max_rate`, `q`, `include_inactive` (admin) |
| GET | `/api/courts/sports` | autenticado | Deportes disponibles (para filtros) |
| GET | `/api/courts/{id}` | autenticado | Detalle con horarios |
| GET | `/api/courts/{id}/availability` | autenticado | Grilla de `days` (1–31, por defecto 7) desde `start_date`, con estado `available`/`booked`/`past` por hora |
| POST/PUT | `/api/courts`, `/api/courts/{id}` | admin | Crear (horario 06–22 por defecto o `schedules`) / editar |
| DELETE | `/api/courts/{id}` | admin | Desactivación lógica |
| GET/PUT | `/api/courts/{id}/schedules` | autenticado / admin | Ver / reemplazar el horario semanal |
| GET | `/api/reservations` | autenticado | Propias (admin: todas). Filtros `status`, `court_id`, `start_date`, `end_date`, `user_id` |
| GET | `/api/reservations/{id}` | dueño/admin | Detalle |
| POST | `/api/reservations` | autenticado | Crear (201 / 409 / 422) |
| PUT | `/api/reservations/{id}` | dueño/admin | Modificar franja o cancha |
| PATCH | `/api/reservations/{id}/cancel` | dueño/admin | Cancelar (409 si ya estaba cancelada) |
| GET | `/api/reports/summary` | admin | KPIs, ocupación, por cancha, por día y por día de semana. Filtros `start_date`, `end_date` (mes actual por defecto), `court_id`, `sport_type` |
| GET | `/api/reports/reservations.csv` | admin | Exportación CSV (UTF-8 con BOM) con los mismos filtros |
| GET/PATCH | `/api/users`, `/api/users/{id}` | admin | Listar, cambiar rol o activar/desactivar |

### Cambios incompatibles con la API del Sprint 1–2

| Antes | Ahora |
|---|---|
| `/api/bookings` | `/api/reservations` |
| `/api/availability?court_id&booking_date` | `/api/courts/{id}/availability?start_date&days` |
| ids `"court-1"` (texto) | ids enteros |
| `role`: `client`/`admin` | `cliente`/`administrador` |
| `name`, `sport`, `price_per_hour`, `active`, `weekly_schedule` | `full_name` (usuario), `sport_type`, `hourly_rate`, `is_active`, `schedules[]` |
| `booking_date`, `price`, `status: confirmed` | `reservation_date`, `hourly_rate_snapshot` + `total_amount`, `status: CONFIRMED` |
| reporte `total_bookings`, `revenue` por cancha | `total_reservations`, `occupancy_rate`, `by_day`, `by_weekday`, … |

El frontend actual todavía usa la API anterior; se adapta en la fase de frontend.

## Pruebas

```powershell
cd backend
pytest                                   # SQLite en memoria (rápido, sin servicios)
$env:TEST_DATABASE_URL = "postgresql+psycopg://playgrid:playgrid@localhost:5432/playgrid_test"
pytest                                   # misma suite contra PostgreSQL real
```

Hay 48 pruebas (2 de concurrencia real solo se ejecutan con PostgreSQL). Cubren autenticación y roles, CRUD de canchas y horarios, validaciones de franja, solapes, el índice parcial y los `CHECK` de la BD, el mapeo de `IntegrityError` a 409, reservas simultáneas en varios hilos, la tarifa congelada, la cancelación, los reportes con ocupación y la exportación CSV.
