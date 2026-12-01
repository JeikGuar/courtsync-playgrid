# CourtSync PlayGrid

PlayGrid es una plataforma web para consultar canchas deportivas y gestionar reservas. El backend (FastAPI) persiste en PostgreSQL 16 con migraciones Alembic, siguiendo el modelo ER del artefacto técnico HU06. Detalle técnico y API: [docs/backend-postgresql.md](docs/backend-postgresql.md).

## Alcance implementado

- HU02: registro, login JWT y roles `cliente`/`administrador`.
- HU03: consulta de canchas y CRUD administrativo con desactivación.
- HU04: creación, consulta y cancelación de reservas; horario, fecha, tarifa histórica y doble reserva.
- HU05: reportes administrativos con ocupación, ingresos por cancha/día y exportación CSV.
- Persistencia PostgreSQL + Alembic: `users`, `courts`, `court_schedules`, `reservations` con índice único parcial anti doble reserva y tarifa histórica congelada.
- HU06: arquitectura React + FastAPI y experiencia responsive basada en los mockups (`docs/mockups/`).
- Frontend (React 19 + Vite): login con acceso rápido demo, grilla semanal interactiva de horarios con reserva directa, filtros avanzados de reservas, dashboard administrativo con KPIs, gráficas y exportación CSV, gestión de canchas, horarios y usuarios.

## Ejecución con Docker (recomendado)

```powershell
docker compose up
```

Levanta PostgreSQL (`db`), aplica `alembic upgrade head`, carga los datos demo y arranca backend y frontend (zona horaria `America/Bogota`). La primera vez tarda unos minutos mientras se instalan dependencias.

| Servicio | URL |
|---|---|
| Aplicación | http://localhost:5173 |
| API (Swagger) | http://localhost:8000/docs |
| Salud de la API | http://localhost:8000/api/health |

## Ejecución local

Backend (requiere un PostgreSQL accesible; puedes levantar solo la base con `docker compose up db`):

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
$env:DATABASE_URL = "postgresql+psycopg://playgrid:playgrid@localhost:5432/playgrid"
alembic upgrade head
uvicorn app.main:app --reload
```

API: `http://localhost:8000/docs` · salud: `http://localhost:8000/api/health`

Usuarios demo: `demo@playgrid.com` / `Demo123!`; `admin@playgrid.com` / `Admin123!`.

Frontend:

```powershell
cd frontend
npm install
npm run dev
```

La aplicación queda disponible en `http://localhost:5173`. Para apuntar a otra API: `$env:VITE_API_URL = "https://.../api"`.

Pruebas:

```powershell
cd backend; pytest        # usa SQLite en memoria; TEST_DATABASE_URL para PostgreSQL
cd ..\frontend; npm test; npm run build
```

## Pendiente

Infraestructura AWS (S3/CloudFront, App Runner, RDS) y CI/CD corresponden a una fase posterior del roadmap.
