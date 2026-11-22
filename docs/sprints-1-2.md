# Entrega Sprint 1 y Sprint 2

El repositorio partía de un estado inicial, por lo que se creó una arquitectura monorepo con `backend/` (FastAPI) y `frontend/` (React/Vite). La persistencia se encapsuló en `MemoryStore`, conservando interfaces de API migrables a PostgreSQL.

## Endpoints principales

| Método | Ruta | Alcance |
|---|---|---|
| GET | `/api/health` | Estado de servicio |
| POST | `/api/auth/register` | Registro cliente |
| POST | `/api/auth/login` | JWT y roles |
| GET | `/api/auth/me` | Sesión actual |
| GET/POST | `/api/courts` | Consulta filtrada y creación admin |
| PUT/DELETE | `/api/courts/{id}` | Edición y desactivación admin |
| GET | `/api/availability` | Horarios semanales y ocupados |
| GET/POST/PUT | `/api/bookings` | Reservas propias, creación y modificación |
| PATCH | `/api/bookings/{id}/cancel` | Cancelación autorizada |
| GET | `/api/reports/summary` | Reporte admin con fechas y cancha |

## Criterios verificados

- Un cliente no puede acceder al reporte ni administrar canchas.
- El registro público siempre asigna rol cliente.
- Se rechazan reservas fuera del horario o en fechas pasadas.
- Se rechazan franjas solapadas para la misma cancha y fecha bajo un lock de proceso.
- La tarifa se guarda en la reserva al confirmar.
- Las reservas canceladas no suman al reporte activo.
- Los reportes calculan horas utilizadas y permiten filtrar por rango de fechas y cancha.
