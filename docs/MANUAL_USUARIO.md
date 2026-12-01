# Manual de Usuario — PlayGrid

**Universidad de Caldas · CourtSync Labs LLC · Plataforma PlayGrid**\
HU08 — Calidad, documentación y cierre · Actividad 1.3.4.2 · Versión 1.0 · 1 de diciembre de 2026

---

## Contenido

1. [Qué es PlayGrid](#1-qué-es-playgrid)
2. [Acceso a la plataforma](#2-acceso-a-la-plataforma)
3. [Guía del Cliente](#3-guía-del-cliente)
4. [Guía del Administrador](#4-guía-del-administrador)
5. [Reglas del sistema](#5-reglas-del-sistema)
6. [Mensajes frecuentes y solución de problemas](#6-mensajes-frecuentes-y-solución-de-problemas)

---

## 1. Qué es PlayGrid

PlayGrid es una aplicación web para consultar la disponibilidad de canchas deportivas y reservarlas por horas. Tiene dos tipos de usuario:

| Rol | Qué puede hacer |
|---|---|
| **Cliente** | Registrarse, ver la grilla de horarios, reservar, modificar y cancelar sus propias reservas. |
| **Administrador** | Todo lo del cliente, más: dashboard de utilización con gráficas y exportación CSV, ver todas las reservas, gestionar canchas y sus horarios semanales, y gestionar usuarios. |

La aplicación funciona en computador, tableta y celular desde cualquier navegador actualizado (Chrome, Edge, Firefox o Safari).

## 2. Acceso a la plataforma

| Recurso | Dirección (entorno de demostración local) |
|---|---|
| Aplicación | http://localhost:5173 |

**Cuentas de demostración:**

| Rol | Correo | Contraseña |
|---|---|---|
| Cliente | `demo@playgrid.com` | `Demo123!` |
| Administrador | `admin@playgrid.com` | `Admin123!` |

### 2.1 Iniciar sesión

![Pantalla de inicio de sesión](capturas/01-login.jpg)

1. Abra la aplicación. Aparece **Bienvenido de nuevo / Accede a tu portal**.
2. Escriba su **correo electrónico** y **contraseña**.
3. (Opcional) Deje marcado **Recordarme en este equipo** para mantener la sesión aunque cierre el navegador. Si lo desmarca, la sesión termina al cerrar la pestaña.
4. Pulse **Iniciar sesión**.

**Acceso rápido demo:** los botones **Cliente demo** y **Administrador demo** inician sesión directamente con las cuentas de demostración.

En la esquina inferior derecha, **Estado de la plataforma** indica si el servidor responde (**Operativa**) o no (**Sin conexión con la API**).

### 2.2 Crear una cuenta (registro)

![Formulario de registro](capturas/02-registro.jpg)

1. En la pantalla de inicio pulse **¿No tienes una cuenta? Regístrate**.
2. Complete **Nombre completo** (mínimo 2 caracteres), **Correo electrónico** y **Contraseña** (mínimo 8 caracteres).
3. Pulse **Crear cuenta**. Entrará directamente al portal.

Las cuentas creadas por registro siempre son de **Cliente**. Solo un administrador puede convertir una cuenta en administrador (ver [4.4](#44-gestión-de-usuarios)). Si el correo ya existe, verá *"El correo ya está registrado"*.

### 2.3 Cerrar sesión

Pulse el ícono de salida (→) en la esquina superior derecha, junto a su nombre. Por seguridad, la sesión también expira automáticamente a las 8 horas; en ese caso verá *"Tu sesión expiró. Vuelve a iniciar sesión."*

---

## 3. Guía del Cliente

Al entrar, el cliente ve la barra superior con dos secciones: **Horarios** y **Mis reservas**.

### 3.1 La grilla semanal de horarios

![Grilla semanal de horarios](capturas/03-cliente-grilla-semanal.jpg)

La pantalla **Horarios** tiene tres zonas:

- **Panel izquierdo:** calendario mensual, filtros y detalle de la reserva.
- **Barra de vista:** **Semana por cancha** o **Día por canchas**, navegación de fechas (‹ ›) y botón **Hoy**.
- **Grilla:** filas = horas, columnas = días (o canchas). Cada bloque es una hora.

**Significado de los colores (leyenda sobre la grilla):**

| Bloque | Significado | ¿Se puede pulsar? |
|---|---|---|
| **Disponible** (verde, con tarifa `$18/h`) | Libre para reservar. | Sí |
| **Seleccionado** (borde azul oscuro con ✓) | Bloque que usted eligió y aún no confirmó. | Sí (para quitarlo) |
| **Tu reserva** (verde claro) | Reserva confirmada suya. | No |
| **Ocupado** (gris) | Reservado por otra persona. | No |
| **No disponible** (gris claro) | La hora ya pasó. | No |
| **Cerrado** (gris claro) | La cancha no abre a esa hora o ese día. | No |

**Cambiar de semana o día:** use las flechas ‹ › junto a la fecha, pulse **Hoy** o elija un día en el calendario de la izquierda (la semana seleccionada se resalta en verde claro).

**Cambiar de cancha (vista semana):** pulse una de las pestañas de cancha sobre la grilla (por ejemplo *Arena Norte · Pádel · $18/h*).

### 3.2 Filtrar canchas

En el panel **Filtrar canchas**:

1. Marque uno o varios **deportes** (Básquetbol, Fútbol 5, Pádel, Tenis…). Si no marca ninguno se muestran todos.
2. Mueva el control **Tarifa máxima** para ocultar las canchas más caras que ese valor.
3. Pulse **Limpiar filtros** para volver a ver todas.

Los filtros se combinan entre sí y afectan tanto a las pestañas de canchas como a la vista por día.

### 3.3 Crear una reserva

1. Elija la cancha (pestaña) y la semana.
2. Pulse un bloque **Disponible**. Cambia a **Seleccionado**.
3. Para reservar varias horas seguidas, pulse los bloques **contiguos** (inmediatamente arriba o abajo) del mismo día. Pulsar un bloque de otro día u otra cancha inicia una selección nueva.

   ![Selección de dos bloques contiguos](capturas/04-cliente-seleccion-bloques.jpg)

4. Revise **Detalle de la reserva** en el panel izquierdo: cancha, fecha, horario, duración × tarifa y **Total**.
5. Pulse **Confirmar reserva**. Aparece el aviso *"Reserva confirmada: …"* y los bloques pasan a **Tu reserva**.

   ![Reserva confirmada](capturas/05-cliente-reserva-confirmada.jpg)

Para descartar la selección sin reservar, pulse **Limpiar selección** o vuelva a pulsar los bloques seleccionados.

> Si otra persona reservó la misma franja segundos antes que usted, verá *"La cancha ya está reservada en esa franja"* y la grilla se actualizará sola. Elija otro horario.

### 3.4 Ver todas las canchas de un día

Pulse **Día por canchas** (o el nombre de un día en la cabecera de la vista semanal). Las columnas pasan a ser las canchas filtradas, para comparar disponibilidad en una misma fecha. Puede reservar desde esta vista igual que en la semanal.

![Vista por día con todas las canchas](capturas/06-cliente-vista-dia.jpg)

### 3.5 Mis reservas y filtros avanzados

Pulse **Mis reservas** en la barra superior.

![Mis reservas con filtro de estado Confirmadas](capturas/07-cliente-mis-reservas-filtros.jpg)

La tabla muestra cancha, deporte, fecha, horario, tarifa por hora, total y estado (**Confirmada** o **Cancelada**). Sobre ella está el resumen: número de reservas, confirmadas e **Importe confirmado**.

**Filtros avanzados** (se pueden combinar):

| Filtro | Uso |
|---|---|
| Cancha | Una cancha concreta o *Todas*. |
| Deporte | Un tipo de deporte o *Todos*. |
| Desde / Hasta | Rango de fechas de la reserva. |
| Estado | *Confirmadas*, *Canceladas* o *Todos*. |
| Tarifa mín. / máx. ($/h) | Rango de la tarifa con la que se confirmó la reserva. |

**Atajos:** **Próximas** (desde hoy, solo confirmadas), **Próximos 7 días**, **Este mes**. El número verde junto a *Filtros avanzados* indica cuántos filtros están activos; **Limpiar** los quita todos.

### 3.6 Modificar una reserva

1. En **Mis reservas**, pulse **Modificar** en la fila de la reserva.
2. En la ventana **Modificar reserva** cambie la **cancha**, la **fecha**, la hora de **inicio** y de **fin**. Las listas de horas solo ofrecen horarios libres (incluidas las horas de su propia reserva).
3. Revise el **Nuevo total**: se calcula con la **tarifa vigente** de la cancha elegida.
4. Pulse **Guardar cambios**.

![Modificar reserva](capturas/08-cliente-modificar-reserva.jpg)

### 3.7 Cancelar una reserva

1. En **Mis reservas**, pulse **Cancelar** en la fila de la reserva.
2. Confirme con **Sí, cancelar** (o **Volver** para no cancelar).

![Confirmación de cancelación](capturas/09-cliente-cancelar-reserva.jpg)

La reserva queda en estado **Cancelada**, conserva su historial y la franja vuelve a quedar disponible para otros clientes.

> Los botones **Modificar** y **Cancelar** solo aparecen en reservas **confirmadas que aún no han comenzado**.

### 3.8 Uso desde el celular

En pantallas pequeñas el menú queda bajo el logo, los paneles se apilan y la grilla se desplaza horizontalmente con el dedo (la columna de horas queda fija). Las tablas se muestran como tarjetas.

![Grilla en celular](capturas/15-movil-grilla.jpg)

---

## 4. Guía del Administrador

El administrador ve en la barra superior: **Dashboard**, **Horarios**, **Reservas**, **Canchas** y **Usuarios**, más el botón **Reservar ahora**. Al iniciar sesión entra al Dashboard.

### 4.1 Dashboard de utilización (KPIs, gráficas y CSV)

![Dashboard de utilización](capturas/10-admin-dashboard.jpg)

**Filtros del reporte:** **Desde**, **Hasta**, **Cancha** y **Deporte**. Por defecto muestra desde 7 días atrás hasta 30 días adelante. Atajos: **Próximos 30 días** y **Este mes**. Todo el dashboard se recalcula al cambiar un filtro.

**Tarjetas KPI:**

| Tarjeta | Cómo se calcula |
|---|---|
| **Reservas confirmadas** | Reservas en estado confirmada dentro del periodo. Si hay canceladas, se indica *"N canceladas"*. |
| **Utilización** | Horas reservadas ÷ horas disponibles según los horarios de apertura de las canchas en el periodo. La barra verde muestra el porcentaje. |
| **Ingresos activos** | Suma del total de las reservas confirmadas (con su tarifa congelada) y ticket medio. |
| **Canchas en el reporte** | Canchas incluidas por los filtros y cuántas tuvieron reservas. |

**Gráficas:**

- **Historial por día:** barras por cada día del periodo. El selector de la esquina cambia la métrica: **Reservas**, **Horas** o **Ingresos**. Pase el cursor sobre una barra para ver el valor exacto.
- **… por día de la semana:** acumulado de lunes a domingo con la misma métrica.
- **Ocupación por cancha:** porcentaje de utilización de cada cancha, con reservas, horas e ingresos.
- **Actividad reciente:** las últimas reservas creadas, con cliente, cancha y estado.

**Exportar CSV:**

1. Ajuste los filtros (periodo, cancha, deporte).
2. Pulse **Exportar CSV** (arriba a la derecha).
3. Se descarga `playgrid-reservas_AAAA-MM-DD_AAAA-MM-DD.csv` y aparece el aviso *"CSV descargado: …"*.

El archivo incluye **todas** las reservas del periodo (confirmadas y canceladas) con las columnas: `id, fecha, inicio, fin, horas, cancha, deporte, cliente, correo, tarifa_hora, total, estado, creada, cancelada`. Está codificado en UTF-8 con BOM, por lo que Excel muestra bien tildes y eñes.

### 4.2 Reservas de todos los clientes

**Reservas** muestra las reservas de toda la plataforma con las mismas herramientas de [3.5](#35-mis-reservas-y-filtros-avanzados), más la columna **Cliente** y el filtro **Cliente o cancha** (búsqueda por texto).

![Reservas (administrador)](capturas/11-admin-reservas.jpg)

A diferencia del cliente, el administrador puede modificar o cancelar una reserva confirmada **aunque ya haya comenzado** (por ejemplo, para corregir un registro).

El administrador también puede reservar desde **Horarios** o **Reservar ahora**, igual que un cliente.

### 4.3 Gestión de canchas y horarios (court_schedules)

![Canchas y horarios](capturas/12-admin-canchas.jpg)

Cada tarjeta muestra deporte, descripción, estado (**Activa**/**Inactiva**), tarifa por hora y el horario de lunes a domingo (por ejemplo `07–23 h` o **Cerrado**). La casilla **Mostrar inactivas** permite ocultarlas.

**Crear una cancha:**

1. Pulse **Nueva cancha**.
2. Complete **Nombre**, **Deporte** (puede elegir uno existente o escribir uno nuevo), **Tarifa por hora ($)** y, opcionalmente, **Descripción**.
3. Deje marcada **Cancha activa** para que sea visible y reservable.
4. Ajuste el **Horario semanal** (por defecto 06:00–22:00 todos los días; ver abajo).
5. Pulse **Guardar**.

**Editar una cancha y su horario:** pulse **Editar y horarios** en la tarjeta, cambie los datos y pulse **Guardar**.

![Editar cancha y horario semanal](capturas/13-admin-editar-cancha-horarios.jpg)

**Editor de horario semanal (court_schedules):**

- Cada día tiene un interruptor: **encendido** = abre ese día; **apagado** = **Cerrado**.
- Para los días abiertos elija la hora de **apertura** y de **cierre** (en punto). A la derecha se ve cuántas horas abre.
- **Aplicar el primer horario a toda la semana** copia el horario del primer día abierto a los siete días.
- La apertura debe ser anterior al cierre; si no, la fila se marca en rojo y **Guardar** queda deshabilitado.

> **Cambiar la tarifa no altera las reservas existentes:** cada reserva conserva la tarifa con la que se confirmó. La nueva tarifa solo aplica a reservas nuevas o modificadas.
>
> Cambiar el horario afecta a las reservas **nuevas**; las reservas ya confirmadas no se eliminan.

**Desactivar / reactivar:**

- **Desactivar** (con confirmación) oculta la cancha a los clientes y ya no se puede reservar. Las reservas existentes y su historial se conservan.
- **Reactivar** la vuelve a poner disponible con sus datos y horarios.

### 4.4 Gestión de usuarios

![Usuarios](capturas/14-admin-usuarios.jpg)

La pantalla **Usuarios** lista nombre, correo, rol, fecha de alta y estado. Use **Buscar por nombre o correo** para filtrar.

- **Cambiar rol:** elija *Cliente* o *Administrador* en la columna **Rol**. El cambio se aplica de inmediato.
- **Activar / desactivar:** use el interruptor de **Estado**. Un usuario **inactivo** no puede iniciar sesión y su sesión abierta deja de funcionar.
- Por seguridad, un administrador **no puede cambiar su propio rol ni desactivarse** (su fila aparece marcada *(tú)* con los controles bloqueados).

---

## 5. Reglas del sistema

| Regla | Detalle |
|---|---|
| Horas en punto | Las reservas empiezan y terminan en hora exacta (08:00, 09:00…). Se pueden reservar varias horas seguidas. |
| Solo a futuro | No se puede reservar una fecha pasada ni una hora que ya comenzó hoy. |
| Horario de la cancha | La reserva debe quedar dentro del horario de apertura de ese día; si la cancha está cerrada ese día, no se puede reservar. |
| Sin doble reserva | Una cancha no puede tener dos reservas confirmadas que se crucen en el tiempo, aunque se intenten al mismo segundo. |
| Tarifa congelada | El precio se fija al confirmar (o modificar) la reserva y no cambia si luego se modifica la tarifa de la cancha. |
| Modificar / cancelar | El cliente solo puede hacerlo antes de que la reserva comience; el administrador, en cualquier momento. Una reserva cancelada no se puede volver a cancelar ni modificar. |
| Zona horaria | Las horas se manejan en hora de Colombia (America/Bogota). |

## 6. Mensajes frecuentes y solución de problemas

| Mensaje | Causa | Qué hacer |
|---|---|---|
| *Correo o contraseña incorrectos* | Datos mal escritos. | Verifique mayúsculas y el correo. |
| *La cuenta está desactivada* | Un administrador desactivó la cuenta. | Contacte al administrador. |
| *Tu sesión expiró. Vuelve a iniciar sesión.* | Pasaron 8 horas o la cuenta fue desactivada. | Inicie sesión de nuevo. |
| *La cancha ya está reservada en esa franja* | Otra persona reservó antes o la franja se cruza con otra reserva. | Elija otro horario; la grilla se actualiza sola. |
| *No puedes reservar una fecha u hora pasada* | La hora elegida ya comenzó. | Elija un horario futuro. |
| *La franja está fuera del horario de la cancha (HH:MM–HH:MM)* | La reserva sale del horario de apertura. | Ajuste inicio o fin al horario indicado. |
| *La cancha no abre ese día* | El día está marcado como cerrado. | Elija otra fecha u otra cancha. |
| *No puedes modificar/cancelar una reserva que ya comenzó* | La reserva ya inició. | Solicite el cambio a un administrador. |
| *Estado de la plataforma: Sin conexión con la API* | El servidor no responde. | Espere unos minutos o avise al soporte técnico (ver Manual Técnico, sección de despliegue). |
