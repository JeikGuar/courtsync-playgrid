# Informe Final de Cierre — Plataforma PlayGrid

**Universidad de Caldas · CourtSync Labs LLC · Plataforma PlayGrid**\
HU08 — Calidad, documentación y cierre · Actividad 1.3.4.3 · Versión 1.0 · 1 de diciembre de 2026

| Dato | Valor |
|---|---|
| Proyecto | PlayGrid: consulta de canchas deportivas y gestión de reservas |
| Equipo | Jeisson David Guarin (Scrum Master / QA / Infraestructura / Documentación) · Leda Beatriz van Grieken (Product Owner / Base de datos) · José Roman Maturana (Tech Lead) |
| Repositorio | `github.com/JeikGuar/courtsync-playgrid`, rama `main` (commit `b234bda`, merge del PR #1) |
| Stack | React 19 + Vite 8 · FastAPI · PostgreSQL 16 + Alembic · Docker Compose |
| Documentos relacionados | [Manual de Usuario](MANUAL_USUARIO.md) · [Manual Técnico](MANUAL_TECNICO.md) · [Modelo ER y arquitectura (HU06)](Modelo_ER_PlayGrid.pdf) |

---

## 1. Resumen ejecutivo

PlayGrid se entrega como una aplicación web funcional, con persistencia real en PostgreSQL 16 y un entorno demostrativo reproducible con un solo comando (`docker compose up`). Permite a los clientes consultar una grilla semanal de disponibilidad, reservar por horas, modificar y cancelar. Los administradores disponen de un dashboard de utilización e ingresos con gráficas y exportación CSV, y gestionan canchas, horarios semanales y usuarios.

El riesgo funcional principal del negocio, la **doble reserva simultánea**, está controlado con dos defensas: un bloqueo transaccional por cancha y el índice único parcial `uq_active_court_slot`. Esto se verificó con 8 usuarios concurrentes sobre PostgreSQL 16 real.

**Resultado de calidad (ejecución del 1 de diciembre de 2026 sobre `main`):**

| Indicador | Resultado |
|---|---|
| Pruebas backend en PostgreSQL 16.16 | **48 / 48 aprobadas** (incluye 2 escenarios de concurrencia con 8 hilos) |
| Pruebas backend en SQLite (ejecución rápida) | 46 aprobadas, 2 omitidas por diseño (concurrencia requiere PostgreSQL) |
| Pruebas frontend (Vitest + Testing Library) | **24 / 24 aprobadas** |
| Build de producción del frontend | Exitoso |
| Coherencia migración ↔ modelos (`alembic check`) | Sin diferencias |
| Recorrido real en navegador (Chrome) | Sin errores de consola; sin desbordamiento horizontal en móvil |

**Estado global:** HU02–HU06 cumplidas; HU08 cumplida a falta de aplicar la encuesta y realizar la sustentación. HU07 está cumplida en el ambiente demostrativo; el despliegue en AWS debe confirmarlo su responsable. HU01 requiere anexar las evidencias que están en Jira (ver sección 2).

## 2. Cumplimiento de historias de usuario (HU01–HU08)

| HU | Título | Alcance comprometido | Entregado / evidencia | Estado |
|---|---|---|---|---|
| **HU01** | Gestión del proyecto y seguimiento Scrum (30 h) | Planificación, backlog priorizado en Jira, responsables, estimaciones, seguimiento de sprints (dailies, minutas, revisión, retrospectiva), control de riesgos e impedimentos. | La gestión se llevó en Jira (fuera del repositorio). En el repositorio: entrega de Sprints 1–2 (`docs/sprints-1-2.md`), flujo por ramas con *Pull Request* revisado y fusionado (PR #1) y registro de riesgos de este informe (sección 4). | **Ejecutada — anexar evidencias de Jira** (backlog, minutas, revisión y retrospectiva) |
| **HU02** | Registro, autenticación y acceso por roles (3 PE — 18 h) | Registro, login JWT, roles cliente/administrador. | `/api/auth/*`, roles `cliente`/`administrador` según DDL, desactivación de usuarios, acceso rápido demo, "Recordarme". 10 pruebas backend + 6 frontend. | **Cumplida** |
| **HU03** | Administración de canchas y horarios (3 PE — 18 h) | Consulta con filtros y CRUD administrativo con desactivación. | Filtros por deporte, tarifa y texto; CRUD con desactivación lógica y reactivación; editor de horarios semanales (`court_schedules`). 9 pruebas backend + 2 frontend. | **Cumplida** |
| **HU04** | Gestión de reservas y validación de disponibilidad (5 PE — 30 h) | Crear, consultar, modificar y cancelar; validar horario y fecha; tarifa histórica; evitar doble reserva. | Grilla semanal interactiva con selección de varias horas; validaciones; tarifa congelada (`hourly_rate_snapshot`); bloqueo `FOR UPDATE` + índice parcial; filtros avanzados. 21 pruebas backend (incluida concurrencia) + 5 frontend. | **Cumplida** |
| **HU05** | Reportes de utilización e importes (2 PE — 12 h) | Resumen de reservas e ingresos. | Dashboard con KPIs (reservas, utilización, ingresos), gráficas por día y por día de semana, ocupación por cancha, actividad reciente, exportación CSV. 5 pruebas backend + 1 frontend. | **Cumplida** |
| **HU06** | Diseño funcional, interfaces y arquitectura (3 PE — 18 h) | Casos de uso, modelo ER, arquitectura y UX responsive. | Modelo ER y DDL implementados de forma idéntica (migración Alembic `0001`); interfaz según mockups `login.jpg`, `horarios.jpg` y `dashboard.jpg` con la identidad CourtSync Labs. | **Cumplida** |
| **HU07** | Infraestructura AWS y entrega técnica (12 h) | Despliegue en ambiente demostrativo accesible y reproducible; AWS us-east-1 (VPC, RDS, App Runner, S3/CloudFront, Secrets Manager). | **En el repositorio:** Docker Compose con PostgreSQL 16 (*healthcheck*), migraciones automáticas, semilla y zona horaria; verificado de punta a punta. Guía de mapeo a AWS en el Manual Técnico §9.4. **AWS:** a cargo de Jeisson Guarin, fuera de este repositorio. | **Ambiente demostrativo cumplido · AWS: confirmar con el responsable** |
| **HU08** | Calidad, documentación y cierre (24 h) | Validación de flujos críticos (incluida doble reserva simultánea), Manual de Usuario, Manual Técnico, Informe Final con evidencias, encuesta de satisfacción, lecciones aprendidas y sustentación. | 72 pruebas automatizadas (48 backend en PostgreSQL + 24 frontend) y recorrido real en navegador; `MANUAL_USUARIO.md` con 15 capturas; `MANUAL_TECNICO.md`; este informe; plantilla de encuesta (sección 5); lecciones aprendidas (sección 6); versiones PDF en `docs/entregables_pdf/`. | **Cumplida — pendiente aplicar la encuesta y realizar la sustentación** |

## 3. Evidencias de pruebas

### 3.1 Ambiente de ejecución (1 de diciembre de 2026)

| Elemento | Versión |
|---|---|
| Sistema operativo | Windows 11 |
| Base de datos de prueba | PostgreSQL 16.16 (contenedor `postgres:16-alpine`), base `playgrid_test` |
| Backend | Python 3.15 (entorno local) · pytest 9.2.0 · FastAPI 0.165.0 · SQLAlchemy 2.1.9 |
| Frontend | Node.js 24 · Vitest 5.1.2 · Testing Library · jsdom |
| Código probado | `main` @ `b234bda` (idéntico al último commit de la rama de desarrollo `a168c4e`) |

Las salidas completas están en [`docs/evidencias/`](evidencias/): `pytest_postgresql.txt`, `pytest_sqlite.txt` y `npm_test.txt`.

### 3.2 Backend — pytest sobre PostgreSQL 16 (48/48)

Comando: `TEST_DATABASE_URL=postgresql+psycopg://…/playgrid_test pytest -vv` → **`48 passed in 13.85s`**

| Archivo | Pruebas | Cobertura funcional |
|---|---|---|
| `test_auth_users.py` | 10 | Health, login (incl. mayúsculas y contraseña errónea), registro siempre como cliente y correos duplicados, validación, token inválido, desactivación de usuarios, protección del propio admin, promoción de rol, semilla idempotente. |
| `test_courts.py` | 9 | Horarios semilla, filtros, autenticación requerida, cliente sin permisos de gestión, creación con horario por defecto o personalizado, validaciones (tarifa, apertura < cierre, día 0–6, horas en punto, días duplicados), edición, desactivación y reactivación, reemplazo de horario semanal aplicado a reservas. |
| `test_reservations.py` | 21 | Tarifa congelada, cambio de tarifa sin afectar reservas, 4 variantes de solape rechazadas, franjas adyacentes permitidas, 6 validaciones (fecha pasada, antes de abrir, después de cerrar, día cerrado, media hora, fin < inicio), hora ya comenzada, cancha inactiva, aislamiento entre clientes, filtros, modificación y conflicto, cancelación (libera franja, no repetible), reglas cliente vs admin, **índice parcial en la BD**, **CHECK en la BD**, **`IntegrityError` → 409**, **concurrencia (2 escenarios)**. |
| `test_availability_reports.py` | 8 | Grilla semanal (ocupado/disponible), días cerrados y franjas pasadas, validación de rango, reporte solo admin, totales y ocupación calculada a mano (3 h / 61 h), filtros por cancha y deporte, rango por defecto y validaciones, **exportación CSV** (cabeceras, filas, canceladas incluidas). |

### 3.3 Validación de doble reserva simultánea (flujo crítico)

Prueba `test_concurrent_reservations_only_one_wins`, ejecutada **solo contra PostgreSQL real**:

- **Montaje:** 8 hilos, cada uno con su propia sesión y conexión a la base de datos, sincronizados con una barrera (`threading.Barrier`) para disparar las reservas en el mismo instante sobre la misma cancha y fecha.
- **Escenario 1:** los 8 piden exactamente la misma franja (10:00–11:00).
- **Escenario 2:** 8 franjas distintas que se solapan entre sí (10–12, 11–12, 09–12, 11–13 ×2), todas compartiendo la hora 11:00–12:00.
- **Criterio de aceptación:** exactamente **1 respuesta 201** y **7 respuestas 409**, y exactamente **1 fila `CONFIRMED`** en la base.
- **Resultado:** ✅ ambos escenarios aprobados. Se ejecutaron en 3 corridas consecutivas el 30 de noviembre y de nuevo el 1 de diciembre, siempre con el mismo resultado.

**Hallazgo durante la validación:** la primera versión del escenario 2 incluía las franjas 09–11 y 11–13, que **no** se solapan entre sí; por eso dos reservas válidas ganaron. Se corrigió el caso de prueba (no el sistema) para que todas compartieran una hora y así validar el bloqueo ante solapes parciales.

Pruebas complementarias en la base de datos:

| Prueba | Qué demuestra |
|---|---|
| `test_partial_unique_index_blocks_duplicate_confirmed_rows` | Aun saltándose la API, PostgreSQL rechaza una segunda fila `CONFIRMED` con la misma cancha, fecha y hora; las `CANCELLED` repetidas sí se permiten. |
| `test_database_check_constraints` | `CHECK (start_time < end_time)` actúa en la base de datos. |
| `test_unique_index_violation_maps_to_409` | Si dos transacciones pasan la validación, el índice rechaza la segunda y la API responde 409 (no 500). |

### 3.4 Frontend — Vitest (24/24)

Comando: `npm test` → **`Test Files 3 passed (3) · Tests 24 passed (24)`**

| Archivo | Pruebas | Cobertura |
|---|---|---|
| `utils.test.js` | 10 | Fechas (0 = lunes, semanas, calendario), selección contigua de franjas, estados de celda, horas reservables, ejes de gráficas, formatos y query string. |
| `app.test.jsx` | 6 | Login con acceso demo y estado de plataforma, navegación por rol (cliente vs admin), error de credenciales, registro con `full_name`, sesión persistente y cierre de sesión. |
| `pages.test.jsx` | 8 | Grilla (disponible con tarifa, ocupado, selección de 2 h, total, *payload* enviado), filtros por deporte y vista por día, manejo del 409, filtros avanzados combinados, cancelación con diálogo, dashboard (KPIs, gráficas, CSV con filtros), editor de horarios y creación de cancha. |

### 3.5 Pruebas manuales e integración

| Verificación | Resultado |
|---|---|
| `docker compose up` desde cero: `alembic upgrade head`, semilla, health `{"status":"ok","database":"postgresql"}` | ✅ |
| DDL generado (`alembic upgrade head --sql`) comparado con el DDL de HU06 | ✅ idéntico |
| Inspección de restricciones en PostgreSQL (`\d reservations`, `\d court_schedules`) | ✅ índice parcial, 4 CHECK, UNIQUE y FK presentes |
| Recorrido completo en Chrome *headless* (login, reserva, vista día, reservas, canchas, edición, dashboard, móvil 390 px) | ✅ 0 errores de consola · 0 px de desbordamiento horizontal |
| Exportación CSV contra la API real (cabeceras `text/csv`, `Content-Disposition`, filas) | ✅ |
| Revisión de la aplicación y de la descarga del CSV por la Product Owner en navegador | ✅ aprobada (30-nov-2026) |

## 4. Gestión de riesgos

Escala: Probabilidad / Impacto = Alta, Media, Baja.

| # | Riesgo | P | I | Respuesta aplicada | Estado |
|---|---|---|---|---|---|
| R1 | Doble reserva por solicitudes simultáneas. | A | A | Bloqueo `SELECT … FOR UPDATE` por cancha, índice único parcial y prueba de concurrencia con 8 hilos en PostgreSQL. | **Mitigado** |
| R2 | Pérdida de datos por almacenamiento en memoria (Sprints 1–2). | A | A | Migración a PostgreSQL 16 con volumen persistente y Alembic. | **Cerrado** |
| R3 | Diferencias entre el modelo ER y la implementación. | M | A | Migración escrita según el DDL de HU06; verificada con `--sql` y `alembic check`. | **Cerrado** |
| R4 | Horas desfasadas: contenedores en UTC (5 h de diferencia). Detectado en las pruebas de integración. | M | A | Zona horaria `America/Bogota` en `db` y `backend`; validación de "franja pasada" según la hora del negocio. | **Cerrado** |
| R5 | Cambio incompatible de API entre backend y frontend. | M | M | Integración en una sola rama y un único PR; documentación de los cambios incompatibles. | **Cerrado** |
| R6 | Dependencias sin versión fija (`latest`), con builds no reproducibles. | M | M | Versiones fijadas en `requirements.txt` y `package.json`. | **Cerrado** |
| R7 | Entorno local heterogéneo (Python 3.15 local frente a 3.12 en Docker; eventos de archivos en Windows). | M | B | Versiones probadas en ambos; *polling* de Vite en Docker. | **Mitigado** |
| R8 | Red lenta al instalar dependencias en contenedores. | M | B | Documentado; la primera ejecución tarda más y las siguientes reutilizan caché. | **Aceptado** |
| R9 | Secreto JWT de desarrollo en `docker-compose.yml`. | B | A | Documentado; en AWS debe venir de Secrets Manager. | **Abierto (para el despliegue)** |
| R10 | Dependencia de una sola persona para el despliegue AWS (HU07). | M | A | Guía de mapeo repositorio → AWS en el Manual Técnico §9.4; ambiente Docker como respaldo demostrable. | **Abierto — seguimiento con el responsable** |
| R11 | Plazo de entrega (cierre el 1-dic-2026, 6:00 p. m.). | A | M | Priorizar flujos críticos y documentación; automatizar evidencias y capturas. | **Mitigado** |

## 5. Plantilla de encuesta de satisfacción

> Aplicar a usuarios piloto (clientes y administradores) después de la sustentación. Tiempo estimado: 5 minutos. Escala: 1 = Totalmente en desacuerdo … 5 = Totalmente de acuerdo.

**Datos del encuestado:** Rol ( ) Cliente ( ) Administrador · Dispositivo ( ) Computador ( ) Celular ( ) Tableta · Fecha: ________

| # | Afirmación | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|---|
| 1 | Me resultó fácil registrarme e iniciar sesión. | ☐ | ☐ | ☐ | ☐ | ☐ |
| 2 | La grilla de horarios me permite ver con claridad qué está disponible. | ☐ | ☐ | ☐ | ☐ | ☐ |
| 3 | Los colores y estados de los bloques (Disponible, Ocupado, Tu reserva…) se entienden sin explicación. | ☐ | ☐ | ☐ | ☐ | ☐ |
| 4 | Reservar una cancha fue rápido (menos de 1 minuto). | ☐ | ☐ | ☐ | ☐ | ☐ |
| 5 | Modificar o cancelar una reserva fue sencillo. | ☐ | ☐ | ☐ | ☐ | ☐ |
| 6 | Los filtros me ayudaron a encontrar lo que buscaba. | ☐ | ☐ | ☐ | ☐ | ☐ |
| 7 | Los mensajes de error me indicaron qué hacer. | ☐ | ☐ | ☐ | ☐ | ☐ |
| 8 | La aplicación funciona bien en mi celular. | ☐ | ☐ | ☐ | ☐ | ☐ |
| 9 | *(Administrador)* El dashboard me da la información que necesito para decidir. | ☐ | ☐ | ☐ | ☐ | ☐ |
| 10 | *(Administrador)* Gestionar canchas y horarios es claro. | ☐ | ☐ | ☐ | ☐ | ☐ |
| 11 | *(Administrador)* El CSV exportado me sirve para mis reportes. | ☐ | ☐ | ☐ | ☐ | ☐ |
| 12 | En general, estoy satisfecho(a) con PlayGrid. | ☐ | ☐ | ☐ | ☐ | ☐ |

**Recomendación (NPS):** ¿Qué tan probable es que recomiende PlayGrid? 0 ☐ 1 ☐ 2 ☐ 3 ☐ 4 ☐ 5 ☐ 6 ☐ 7 ☐ 8 ☐ 9 ☐ 10 ☐

**Preguntas abiertas:**
1. ¿Qué fue lo que más le gustó?
2. ¿Qué le resultó confuso o difícil?
3. ¿Qué función agregaría?

**Tabulación sugerida:** promedio por ítem (meta ≥ 4,0); % de respuestas 4–5 (meta ≥ 80 %); NPS = % promotores (9–10) − % detractores (0–6); agrupar los comentarios abiertos por tema y convertir los recurrentes en elementos del backlog.

| Indicador | Meta | Resultado (completar tras aplicar) |
|---|---|---|
| Satisfacción general (ítem 12) | ≥ 4,0 | |
| Ítems 1–8 (todos los usuarios) | ≥ 4,0 | |
| Ítems 9–11 (administradores) | ≥ 4,0 | |
| NPS | ≥ 30 | |
| Encuestas respondidas | ≥ 10 | |

## 6. Lecciones aprendidas

| # | Lección | Contexto | Recomendación para próximos proyectos |
|---|---|---|---|
| L1 | Las garantías de integridad deben vivir también en la base de datos. | Un índice único parcial por sí solo no detecta solapes parciales; la validación en la API sin bloqueo no resiste concurrencia. | Combinar restricción en la BD y bloqueo transaccional, y probarlo con concurrencia real, no solo con pruebas unitarias. |
| L2 | Las pruebas de concurrencia también pueden estar mal diseñadas. | Un escenario "fallido" se debía a dos franjas que no se solapaban. | Antes de culpar al sistema, revisar que los datos de prueba representen el caso que se quiere demostrar. |
| L3 | La zona horaria es un requisito funcional. | En UTC, el sistema consideraba "pasadas" o "futuras" horas incorrectas y desfasaba fechas de creación. | Fijar la zona horaria del negocio en todos los servicios desde el inicio y probar cerca de medianoche. |
| L4 | Probar en un navegador real encuentra lo que las pruebas unitarias no ven. | El recorrido con capturas reveló un dashboard vacío por el rango de fechas por defecto, gráficas mal escaladas y código desactualizado en el contenedor. | Incluir en la definición de "terminado" un recorrido visual en navegador y en móvil. |
| L5 | Un modelo ER acordado temprano acelera el desarrollo. | El DDL de HU06 permitió escribir la migración y las pruebas sin ambigüedad. | Versionar el modelo de datos junto con el código y validarlo automáticamente. |
| L6 | Fijar versiones de dependencias evita sorpresas. | El proyecto inicial usaba `latest`. | Versiones exactas, archivos de bloqueo y actualizaciones planificadas. |
| L7 | La identidad de Git y la autoría deben definirse antes del primer commit. | Fue necesario reescribir historial para corregir autoría y mensajes. | Configurar `user.name` / `user.email` institucionales al iniciar y acordar convenciones de commits. |
| L8 | Las entregas pequeñas y revisadas por PR reducen el riesgo de integración. | El cambio de persistencia y de interfaz se integró en un único PR revisado. | Ramas cortas por historia, PR con evidencias de pruebas y revisión obligatoria. |

## 7. Pendientes y recomendaciones

| Pendiente | Responsable | Prioridad |
|---|---|---|
| Anexar evidencias de Jira de HU01 (backlog priorizado, minutas, revisión y retrospectiva). | Scrum Master | Alta |
| Confirmar el estado del despliegue AWS de HU07 (URL pública, RDS, Secrets Manager) y anexar evidencia. | Jeisson Guarin | Alta |
| Aplicar la encuesta de satisfacción y completar la tabla de resultados. | Product Owner | Media |
| Realizar la sustentación. | Equipo | Alta |
| Evolución sugerida: recuperación de contraseña, notificaciones por correo, *refresh tokens*, límite de peticiones y CI/CD con ejecución automática de las 72 pruebas. | Equipo | Baja (siguiente versión) |

## 8. Anexos

| Anexo | Ubicación |
|---|---|
| Modelo ER, arquitectura y secuencia (HU06) | `docs/Modelo_ER_PlayGrid.pdf` |
| Mockups de referencia | `docs/mockups/` |
| Capturas de la aplicación | `docs/capturas/` |
| Salidas completas de las pruebas | `docs/evidencias/` |
| Documentación técnica del backend | `docs/backend-postgresql.md` |
| Versiones PDF de los entregables | `docs/entregables_pdf/` |
