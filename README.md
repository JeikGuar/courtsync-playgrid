# CourtSync PlayGrid

PlayGrid es una plataforma web para consultar canchas deportivas y gestionar reservas. Este incremento implementa Sprint 1 y Sprint 2 del roadmap sin base de datos: el backend utiliza un almacén en memoria para una demo local reproducible.

## Alcance implementado

- HU02: registro, login JWT y roles `client`/`admin`.
- HU03: consulta de canchas y CRUD administrativo con desactivación.
- HU04: creación, consulta y cancelación de reservas; horario, fecha, tarifa histórica y doble reserva.
- HU05 (inicio): resumen administrativo de reservas e importes por cancha.
- HU06: arquitectura inicial y experiencia responsive React + FastAPI.

## Ejecución local

Backend:

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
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

La aplicación queda disponible en `http://localhost:5173`.

Pruebas:

```powershell
cd backend; pytest
cd ..\frontend; npm test; npm run build
```

## Restricción deliberada

No se utiliza PostgreSQL/RDS todavía. El estado se reinicia al detener el backend y el secreto JWT es solo de desarrollo. Persistencia, migraciones, concurrencia distribuida, infraestructura AWS y CI/CD corresponden a la fase posterior del roadmap.
