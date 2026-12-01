# Manual Técnico — PlayGrid

**Universidad de Caldas · CourtSync Labs LLC · Plataforma PlayGrid**\
HU08 — Calidad, documentación y cierre · Actividad 1.3.4.2 · Versión 1.0 · 1 de diciembre de 2026\
Base: rama `main` del repositorio `JeikGuar/courtsync-playgrid` (commit `b234bda`, merge del PR #1).

---

## Contenido

1. [Arquitectura](#1-arquitectura)
2. [Estructura del repositorio](#2-estructura-del-repositorio)
3. [Modelo de datos y diccionario](#3-modelo-de-datos-y-diccionario)
4. [Integridad, concurrencia y tarifa congelada](#4-integridad-concurrencia-y-tarifa-congelada)
5. [API REST](#5-api-rest)
6. [Seguridad](#6-seguridad)
7. [Frontend](#7-frontend)
8. [Pruebas automatizadas](#8-pruebas-automatizadas)
9. [Guía de despliegue](#9-guía-de-despliegue)
10. [Operación y solución de problemas](#10-operación-y-solución-de-problemas)
11. [Limitaciones conocidas](#11-limitaciones-conocidas)

---

## 1. Arquitectura

Arquitectura desacoplada en tres capas, alineada con el artefacto técnico HU06 ([Modelo_ER_PlayGrid.pdf](Modelo_ER_PlayGrid.pdf)):

```
             Navegador (cliente / administrador)
                             │ HTTPS
                             ▼
  ┌───────────────────────────────────────────────────┐
  │ Frontend SPA · React 19 + Vite 8 · puerto 5173     │
  └───────────────────────────────────────────────────┘
                             │ JSON + JWT (Bearer)
                             ▼
  ┌───────────────────────────────────────────────────┐
  │ Backend API · FastAPI + Pydantic v2 · puerto 8000  │
  │ SQLAlchemy 2 · documentación Swagger en /docs      │
  └───────────────────────────────────────────────────┘
                             │ SQL (psycopg 3) · transacciones ACID
                             ▼
  ┌───────────────────────────────────────────────────┐
  │ PostgreSQL 16 · esquema por Alembic · puerto 5432  │
  └───────────────────────────────────────────────────┘
   Orquestación local: Docker Compose (db, backend, frontend)
```

| Capa | Tecnología (versión fijada) | Responsabilidad |
|---|---|---|
| Presentación | React 19.3.1, Vite 8.4.0, CSS propio (sin framework), gráficas SVG propias | Login, grilla de horarios, reservas, dashboard, administración. |
| Aplicación | Python 3.12 (Docker), FastAPI 0.165.0, Pydantic 2.14.4, Uvicorn 0.55.0, python-jose 3.5.0, passlib 1.9.5 | API REST, validación, JWT, roles, reglas de negocio, reportes, CSV. |
| Persistencia | PostgreSQL 16 (`postgres:16-alpine`), SQLAlchemy 2.1.9, Alembic 1.20.1, psycopg 3.3.9 | Datos, restricciones, índice parcial, transacciones ACID. |
| Orquestación | Docker Compose (`db`, `backend`, `frontend`), volumen `pgdata` | Entorno demostrativo reproducible (HU07). |

Despliegue objetivo en la nube (HU07, a cargo de Jeisson Guarin, fuera de este repositorio): AWS us-east-1 con VPC, RDS PostgreSQL, App Runner (backend), S3 + CloudFront (frontend) y Secrets Manager (credenciales). La sección [9.4](#94-despliegue-en-aws-referencia-para-hu07) indica cómo se mapea este repositorio a esos servicios.

## 2. Estructura del repositorio

```
courtsync-playgrid/
├── docker-compose.yml           # db + backend + frontend (TZ America/Bogota)
├── README.md
├── backend/
│   ├── requirements.txt         # dependencias fijadas
│   ├── .env.example             # variables de entorno de referencia
│   ├── alembic.ini · alembic/env.py
│   ├── alembic/versions/20261130_0001_initial_schema.py   # migración = DDL HU06
│   ├── app/
│   │   ├── main.py              # app FastAPI, CORS, lifespan (semilla), /api/health
│   │   ├── config.py            # lectura de variables de entorno
│   │   ├── database.py          # engine, SessionLocal, get_db
│   │   ├── models.py            # ORM: User, Court, CourtSchedule, Reservation
│   │   ├── schemas.py           # contratos Pydantic de entrada/salida
│   │   ├── security.py          # hash PBKDF2, JWT, dependencias current_user/admin_user
│   │   ├── services.py          # disponibilidad, validación de franjas, bloqueo, tarifa
│   │   ├── seed.py              # datos demo idempotentes
│   │   └── routers/             # auth, courts, reservations, reports, users
│   └── tests/                   # 48 pruebas pytest
├── frontend/
│   ├── package.json             # dependencias fijadas
│   ├── vite.config.js           # puerto 5173, polling en Docker, config de Vitest
│   ├── public/assets/           # logos CourtSync Labs (original, isotipo, favicon)
│   └── src/
│       ├── main.jsx · App.jsx   # arranque, sesión, navegación por rol
│       ├── api.js               # cliente HTTP, token, descarga CSV
│       ├── utils.js             # fechas, selección de franjas, formatos
│       ├── components/ui.jsx    # Logo, iconos, avisos, modal, gráfica de barras
│       ├── pages/               # Login, Schedule, Reservations, Dashboard, AdminCourts, AdminUsers
│       ├── styles.css           # paleta blanco + verde esmeralda
│       └── test/                # 24 pruebas Vitest + Testing Library
└── docs/                        # modelo ER, mockups, manuales, informe, capturas
```

## 3. Modelo de datos y diccionario

### 3.1 Diagrama entidad-relación

```
users 1 ─────────< reservations >───────── 1 courts 1 ─────────< court_schedules
(id, email UQ, …)   (user_id FK, court_id FK,        (id, hourly_rate …)   (court_id FK, day_of_week,
                     reservation_date, start/end,                           UQ(court_id, day_of_week))
                     hourly_rate_snapshot, total_amount, status)
```

- Un **usuario** realiza 0..N reservas; una **cancha** recibe 0..N reservas.
- Una **cancha** tiene 0..7 horarios (`court_schedules`), uno por día de la semana como máximo.
- Convención de `day_of_week`: **0 = lunes … 6 = domingo** (igual que `date.weekday()` de Python y que el frontend).

### 3.2 Tabla `users`

| Columna | Tipo | Nulo | Por defecto | Restricciones / descripción |
|---|---|---|---|---|
| `id` | `SERIAL` (integer) | No | secuencia | **PK**. |
| `email` | `VARCHAR(150)` | No | — | **UNIQUE**. Se guarda en minúsculas; el login no distingue mayúsculas. |
| `full_name` | `VARCHAR(120)` | No | — | Nombre visible. |
| `password_hash` | `VARCHAR(255)` | No | — | Hash PBKDF2-SHA256 (passlib). Nunca se expone por la API. |
| `role` | `VARCHAR(20)` | No | — | `CHECK (role IN ('cliente','administrador'))` · `ck_users_role`. |
| `is_active` | `BOOLEAN` | No | `true` | Desactivación lógica: impide login e invalida el token. |
| `created_at` | `TIMESTAMP` | No | `CURRENT_TIMESTAMP` | Hora local del servidor de BD (America/Bogota en Docker). |

### 3.3 Tabla `courts`

| Columna | Tipo | Nulo | Por defecto | Restricciones / descripción |
|---|---|---|---|---|
| `id` | `SERIAL` | No | secuencia | **PK**. |
| `name` | `VARCHAR(100)` | No | — | Nombre de la cancha. |
| `sport_type` | `VARCHAR(60)` | No | — | Deporte (texto libre; filtros por coincidencia sin mayúsculas). |
| `description` | `TEXT` | Sí | — | Descripción opcional. |
| `hourly_rate` | `NUMERIC(10,2)` | No | — | Tarifa vigente. `CHECK (hourly_rate > 0)` · `ck_courts_hourly_rate`. |
| `is_active` | `BOOLEAN` | No | `true` | Desactivación lógica para preservar historial. |
| `created_at` | `TIMESTAMP` | No | `CURRENT_TIMESTAMP` | — |

### 3.4 Tabla `court_schedules`

| Columna | Tipo | Nulo | Restricciones / descripción |
|---|---|---|---|
| `id` | `SERIAL` | No | **PK**. |
| `court_id` | `INTEGER` | No | **FK** → `courts(id)` `ON DELETE CASCADE`. |
| `day_of_week` | `SMALLINT` | No | `CHECK (day_of_week BETWEEN 0 AND 6)` · `ck_court_schedules_day`. |
| `open_time` | `TIME` | No | Apertura (hora en punto, validado en la API). |
| `close_time` | `TIME` | No | Cierre. `CHECK (open_time < close_time)` · `ck_court_schedules_times`. |
| — | — | — | **UNIQUE (court_id, day_of_week)** · `uq_court_schedules_court_day`: un horario por día y cancha. Un día sin fila = cerrado. |

### 3.5 Tabla `reservations`

| Columna | Tipo | Nulo | Por defecto | Restricciones / descripción |
|---|---|---|---|---|
| `id` | `SERIAL` | No | secuencia | **PK**. |
| `user_id` | `INTEGER` | No | — | **FK** → `users(id)`. |
| `court_id` | `INTEGER` | No | — | **FK** → `courts(id)`. |
| `reservation_date` | `DATE` | No | — | Fecha de uso. |
| `start_time` | `TIME` | No | — | Inicio (hora en punto). |
| `end_time` | `TIME` | No | — | Fin. `CHECK (start_time < end_time)` · `ck_reservations_times`. |
| `hourly_rate_snapshot` | `NUMERIC(10,2)` | No | — | **Tarifa congelada** al confirmar. `CHECK (> 0)` · `ck_reservations_rate`. |
| `total_amount` | `NUMERIC(10,2)` | No | — | `snapshot × horas`, redondeo half-up a 2 decimales. `CHECK (> 0)` · `ck_reservations_total`. |
| `status` | `VARCHAR(20)` | No | `'CONFIRMED'` | `CHECK (status IN ('CONFIRMED','CANCELLED'))` · `ck_reservations_status`. |
| `created_at` | `TIMESTAMP` | No | `CURRENT_TIMESTAMP` | — |
| `cancelled_at` | `TIMESTAMP` | Sí | — | Se llena al cancelar. |

**Índice único parcial:**

```sql
CREATE UNIQUE INDEX uq_active_court_slot
    ON reservations (court_id, reservation_date, start_time)
    WHERE status = 'CONFIRMED';
```

### 3.6 Migraciones (Alembic)

- Única revisión: `0001` (`backend/alembic/versions/20261130_0001_initial_schema.py`), escrita a mano para reproducir exactamente el DDL de referencia de HU06.
- `alembic upgrade head --sql` genera el DDL de PostgreSQL sin conectarse (útil para revisión).
- `alembic check` confirma que modelos ORM y migración no difieren (resultado: *No new upgrade operations detected*).
- `alembic downgrade base` elimina el esquema en orden inverso.

### 3.7 Datos semilla

Si `SEED_DEMO_DATA=true`, al arrancar el backend (`app/seed.py`) inserta solo si las tablas están vacías:

| Tipo | Datos |
|---|---|
| Usuarios | `admin@playgrid.com` / `Admin123!` (administrador) · `demo@playgrid.com` / `Demo123!` (cliente) |
| Cancha Central | Fútbol 5 · $25/h · L–V 06–22, S 08–22, D 08–20 |
| Arena Norte | Pádel · $18/h · L–V 07–23, S 08–23, D 08–21 |
| Court Green | Tenis · $20/h · L–V 06–21, S 07–19, D cerrado |
| Domo Sur | Básquetbol · $22/h · L–V 08–22, S 09–20, D 09–18 |

## 4. Integridad, concurrencia y tarifa congelada

### 4.1 Creación atómica de reserva (CU-07)

Implementación en `app/routers/reservations.py` y `app/services.py`:

```
POST /api/reservations
 1. BEGIN (sesión SQLAlchemy por petición)
 2. SELECT … FROM courts WHERE id = :court_id FOR UPDATE        ← lock_active_court()
       └─ 404 si no existe o está inactiva
 3. validate_slot():
       ├─ 422 si fecha/hora ya pasó (hora del servidor, America/Bogota)
       ├─ 422 si la cancha no abre ese día (sin fila en court_schedules)
       ├─ 422 si la franja sale de open_time–close_time
       └─ 409 si existe otra reserva CONFIRMED que se solape (start < fin AND end > inicio)
 4. apply_slot(): hourly_rate_snapshot = courts.hourly_rate ; total_amount = tarifa × horas
 5. INSERT reservations
 6. COMMIT  ── si uq_active_court_slot lo rechaza → ROLLBACK → 409 "La cancha ya está reservada en esa franja"
```

**Dos defensas complementarias:**

| Defensa | Qué cubre |
|---|---|
| `SELECT … FOR UPDATE` sobre la fila de la cancha | Serializa todas las reservas concurrentes de **una misma cancha**: la segunda transacción espera a que la primera confirme y entonces su validación de solape ya ve la fila nueva. Cubre **solapes parciales** (p. ej. 10–12 frente a 11–12). |
| Índice único parcial `uq_active_court_slot` | Garantía en la base de datos: nunca dos reservas `CONFIRMED` con la misma cancha, fecha y hora de inicio, aunque un proceso se salte la validación de la API. Al ser parcial (`WHERE status = 'CONFIRMED'`), las reservas canceladas no bloquean la franja. |

Las pruebas `test_concurrent_reservations_only_one_wins` (8 hilos simultáneos con barrera, 2 escenarios) verifican en PostgreSQL 16 real que exactamente una reserva gana y las demás reciben 409.

### 4.2 Modificación y cancelación

- `PUT /api/reservations/{id}` aplica la misma secuencia (bloqueo de la cancha destino, validación excluyendo la propia reserva, recálculo con la **tarifa vigente**).
- `PATCH /api/reservations/{id}/cancel` pone `status = 'CANCELLED'` y `cancelled_at`. Responde 409 si ya estaba cancelada.
- Un cliente no puede modificar ni cancelar una reserva que ya comenzó (422); un administrador sí.

### 4.3 Tarifa congelada (`hourly_rate_snapshot`)

La tarifa de la cancha se copia en la reserva al confirmarla. Cambios posteriores en `courts.hourly_rate` **no** alteran reservas existentes; reportes y CSV usan siempre el `total_amount` congelado. Verificado por `test_rate_change_does_not_alter_existing_reservations`.

## 5. API REST

Documentación interactiva: `http://localhost:8000/docs` (Swagger UI). Todas las rutas usan el prefijo `/api`. Las horas viajan como `"HH:MM"` y los importes como números.

| Método | Ruta | Rol | Descripción |
|---|---|---|---|
| GET | `/health` | — | Estado y motor de BD (`postgresql`); 503 si la BD no responde. |
| POST | `/auth/register` | — | Registro; siempre crea `cliente`. 409 si el correo existe. |
| POST | `/auth/login` | — | Formulario OAuth2 (`username`, `password`) → `{access_token, user}`. 401/403. |
| GET | `/auth/me` | autenticado | Usuario actual. |
| GET | `/courts` | autenticado | Filtros `sport_type`, `min_rate`, `max_rate`, `q`, `include_inactive` (solo admin). |
| GET | `/courts/sports` | autenticado | Deportes de canchas activas. |
| GET | `/courts/{id}` | autenticado | Detalle con horarios. |
| GET | `/courts/{id}/availability` | autenticado | `start_date` (hoy por defecto), `days` 1–31 (7). Slots por hora: `available` / `booked` / `past`. |
| POST | `/courts` | admin | Crear (con `schedules` o 06–22 todos los días por defecto). |
| PUT | `/courts/{id}` | admin | Editar datos (no toca horarios). |
| DELETE | `/courts/{id}` | admin | Desactivación lógica. |
| GET / PUT | `/courts/{id}/schedules` | autenticado / admin | Ver / reemplazar el horario semanal completo. |
| GET | `/reservations` | autenticado | Propias (admin: todas). Filtros `status`, `court_id`, `start_date`, `end_date`, `user_id` (admin). |
| GET | `/reservations/{id}` | dueño / admin | Detalle. |
| POST | `/reservations` | autenticado | Crear (201 / 404 / 409 / 422). |
| PUT | `/reservations/{id}` | dueño / admin | Modificar franja o cancha. |
| PATCH | `/reservations/{id}/cancel` | dueño / admin | Cancelar. |
| GET | `/reports/summary` | admin | KPIs, ocupación, por cancha, por día y por día de semana. `start_date`, `end_date` (mes actual por defecto; máx. 366 días), `court_id`, `sport_type`. |
| GET | `/reports/reservations.csv` | admin | CSV UTF-8 con BOM, mismos filtros; incluye canceladas. |
| GET / PATCH | `/users`, `/users/{id}` | admin | Listar; cambiar `role` / `is_active` (no sobre sí mismo). |

**Códigos de respuesta:** 200/201 éxito · 401 token ausente, inválido o usuario inactivo · 403 rol insuficiente o cuenta desactivada en login · 404 recurso inexistente o ajeno · 409 conflicto (doble reserva, correo duplicado, estado inválido) · 422 validación (formato, horario, fecha pasada) · 503 BD no disponible.

**Ocupación (reportes):** `occupancy_rate = horas reservadas confirmadas ÷ horas de apertura` de las canchas incluidas en el periodo (según `court_schedules`).

## 6. Seguridad

| Aspecto | Implementación |
|---|---|
| Contraseñas | PBKDF2-SHA256 (passlib), nunca en respuestas. |
| Autenticación | JWT HS256 (`sub` = id de usuario, `role`, expiración `TOKEN_HOURS`, 8 h por defecto). |
| Autorización | Dependencias `current_user` (token válido y usuario activo) y `admin_user` (rol administrador). Los recursos ajenos responden 404 para no revelar su existencia. |
| Registro | Siempre crea `cliente`; solo un admin promueve roles y no puede degradarse ni desactivarse a sí mismo. |
| CORS | Orígenes permitidos por `CORS_ORIGINS`. |
| Inyección SQL | Consultas parametrizadas vía SQLAlchemy. |
| Token en el navegador | `localStorage` (Recordarme) o `sessionStorage`; un 401 cierra la sesión automáticamente. |
| Secretos | **El `SECRET_KEY` de `docker-compose.yml` es solo de desarrollo**: en cualquier ambiente compartido debe inyectarse desde un gestor de secretos (Secrets Manager en AWS). |

## 7. Frontend

- **Sin router externo:** `App.jsx` decide las vistas por rol y sincroniza el hash (`#/horarios`, `#/reservas`, `#/dashboard`, `#/canchas`, `#/usuarios`).
- **Cliente HTTP** (`api.js`): `VITE_API_URL` (por defecto `http://localhost:8000/api`), adjunta el JWT, traduce errores de FastAPI/Pydantic a mensajes legibles y descarga el CSV como `Blob` respetando `Content-Disposition`.
- **Grilla** (`pages/Schedule.jsx`): carga la disponibilidad de la semana de todas las canchas filtradas en paralelo, marca "Tu reserva" cruzando con las reservas del usuario y gestiona la selección contigua (`nextSelection` en `utils.js`). Tras cada intento de reserva, exitoso o con 409, recarga la grilla.
- **Gráficas**: componente SVG propio (`BarChart`) que mide el ancho real con `ResizeObserver` y usa marcas de eje "redondas" (`niceTicks`).
- **Estilos**: variables CSS con paleta blanco + verde esmeralda (`--emerald #10a571`) y azul marino de la marca (`--navy #14284f`); diseño responsive (≤ 760 px: menú en dos filas, tablas como tarjetas, grilla con desplazamiento horizontal).

## 8. Pruebas automatizadas

| Suite | Herramienta | Pruebas | Comando |
|---|---|---|---|
| Backend | pytest 9.2 + TestClient | 48 (46 en SQLite + 2 de concurrencia solo en PostgreSQL) | `cd backend; pytest` |
| Backend en PostgreSQL real | pytest | 48 | `$env:TEST_DATABASE_URL="postgresql+psycopg://playgrid:playgrid@localhost:5432/playgrid_test"; pytest` |
| Frontend | Vitest 5.1 + Testing Library + jsdom | 24 | `cd frontend; npm test` |
| Build | Vite | — | `cd frontend; npm run build` |

Cada prueba de backend recrea el esquema y la semilla (`tests/conftest.py`), por lo que son independientes entre sí. La base `playgrid_test` se crea una vez con `docker compose exec db psql -U playgrid -c "CREATE DATABASE playgrid_test;"`. Resultados y detalle por archivo: ver [INFORME_FINAL_CIERRE.md](INFORME_FINAL_CIERRE.md#3-evidencias-de-pruebas).

## 9. Guía de despliegue

### 9.1 Requisitos

| Opción | Requisitos |
|---|---|
| Docker (recomendada) | Docker Desktop 4.x con Docker Compose v2, puertos libres 5173, 8000 y 5432, acceso a internet la primera vez (descarga de imágenes y dependencias). |
| Local sin Docker | Python 3.12 (también probado en 3.15), Node.js 22+ (probado en 24), PostgreSQL 16. |

### 9.2 Despliegue con Docker Compose

```powershell
git clone https://github.com/JeikGuar/courtsync-playgrid.git
cd courtsync-playgrid
docker compose up -d
docker compose ps          # db debe estar "healthy"
```

Secuencia automática:

1. `db` (PostgreSQL 16, zona horaria America/Bogota) arranca y pasa el *healthcheck* `pg_isready`.
2. `backend` instala `requirements.txt`, ejecuta **`alembic upgrade head`**, carga la semilla y arranca Uvicorn en el puerto 8000.
3. `frontend` instala dependencias y arranca Vite en el puerto 5173 (con *polling* para detectar cambios en Windows/macOS).

La primera ejecución tarda varios minutos por la instalación de dependencias. Verificación:

| Comprobación | Esperado |
|---|---|
| http://localhost:8000/api/health | `{"status":"ok","database":"postgresql"}` |
| http://localhost:8000/docs | Swagger UI |
| http://localhost:5173 | Login con *Estado de la plataforma: Operativa* |

Comandos útiles: `docker compose logs -f backend` · `docker compose down` (detiene, conserva datos) · `docker compose down -v` (**borra la base de datos**) · `docker compose exec db psql -U playgrid -d playgrid`.

### 9.3 Despliegue local sin Docker

```powershell
# Base de datos (o usar: docker compose up -d db)
# Backend
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
$env:DATABASE_URL = "postgresql+psycopg://playgrid:playgrid@localhost:5432/playgrid"
alembic upgrade head
uvicorn app.main:app --reload
# Frontend (otra terminal)
cd frontend
npm install
npm run dev
```

**Variables de entorno del backend** (ver `backend/.env.example`; no se carga `.env` automáticamente):

| Variable | Por defecto | Uso |
|---|---|---|
| `DATABASE_URL` | `postgresql+psycopg://playgrid:playgrid@localhost:5432/playgrid` | Cadena de conexión SQLAlchemy. |
| `SECRET_KEY` | valor de desarrollo | Firma de JWT. **Cambiar fuera de desarrollo.** |
| `TOKEN_HOURS` | `8` | Vigencia del token. |
| `SEED_DEMO_DATA` | `true` | Carga datos demo si las tablas están vacías. Poner `false` en producción. |
| `CORS_ORIGINS` | `http://localhost:5173,http://localhost:3000` | Orígenes del frontend, separados por coma. |
| `TZ` | (Docker: `America/Bogota`) | Zona horaria que define qué franjas ya pasaron. |

**Frontend:** `VITE_API_URL` (por defecto `http://localhost:8000/api`), `VITE_USE_POLLING` (solo Docker).

### 9.4 Despliegue en AWS (referencia para HU07)

El despliegue en AWS us-east-1 está a cargo de Jeisson Guarin y no forma parte de este repositorio. Correspondencia recomendada:

| Componente del repositorio | Servicio AWS | Notas |
|---|---|---|
| `frontend` → `npm run build` (carpeta `dist/`) | S3 privado + CloudFront (OAC, HTTPS, reglas SPA) | Compilar con `VITE_API_URL=https://<api>/api`. |
| `backend` (FastAPI) | App Runner | Comando de inicio: `alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port 8000`. |
| PostgreSQL 16 | RDS PostgreSQL 16 en subred privada | Security Group que solo admita App Runner (VPC connector). |
| `SECRET_KEY`, `DATABASE_URL` | Secrets Manager | Inyectar como variables de entorno; `SEED_DEMO_DATA=false`; `CORS_ORIGINS` = dominio CloudFront; `TZ=America/Bogota`. |

### 9.5 Respaldo y restauración

```powershell
docker compose exec -T db pg_dump -U playgrid -d playgrid > respaldo_playgrid.sql
Get-Content respaldo_playgrid.sql | docker compose exec -T db psql -U playgrid -d playgrid
```

## 10. Operación y solución de problemas

| Síntoma | Causa probable | Solución |
|---|---|---|
| Login muestra *Sin conexión con la API* | Backend no levantó o aún instala dependencias. | `docker compose logs backend`; esperar *Uvicorn running*. |
| `/api/health` responde 503 | BD caída o `DATABASE_URL` incorrecta. | `docker compose ps`; revisar `db` *healthy*. |
| Puerto 5432/8000/5173 ocupado | Otro servicio local. | Detenerlo o cambiar el mapeo de puertos en `docker-compose.yml`. |
| Cambios de código no se reflejan en Docker | Eventos de archivos no cruzan el volumen. | Ya mitigado con `VITE_USE_POLLING`; si persiste: `docker compose restart frontend`. |
| Horas "pasadas" incorrectas o `created_at` desfasado | Contenedores en UTC. | Mantener `TZ=America/Bogota` en `db` y `backend`. |
| Pruebas de concurrencia omitidas (*skipped*) | Se ejecutó pytest con SQLite. | Definir `TEST_DATABASE_URL` hacia PostgreSQL. |
| Error 409 al reservar | Comportamiento esperado: franja tomada. | Elegir otra franja. |

## 11. Limitaciones conocidas

- Sin recuperación de contraseña, inicio de sesión social ni notificaciones por correo.
- JWT sin *refresh token*: la sesión expira a las 8 horas.
- Reservas solo en horas completas; una sola zona horaria (America/Bogota) y una sola moneda.
- Sin límite de peticiones (*rate limiting*) en la API.
- Infraestructura AWS y CI/CD documentadas como referencia; no automatizadas en este repositorio.
