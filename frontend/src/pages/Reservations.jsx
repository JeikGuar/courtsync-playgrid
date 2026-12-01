import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../api.js';
import { ConfirmDialog, Empty, Icon, Loading, Modal, StatusPill, useToast } from '../components/ui.jsx';
import { ROLE_ADMIN, addDays, formatDate, hourLabel, hourOf, money, monthRange, rate, today } from '../utils.js';

const EMPTY_FILTERS = { court_id: '', sport_type: '', start_date: '', end_date: '', status: '', min_rate: '', max_rate: '', search: '' };

export function applyClientFilters(reservations, filters, courtsById) {
  const search = filters.search.trim().toLowerCase();
  return reservations.filter(r => {
    if (filters.sport_type && courtsById[r.court_id]?.sport_type !== filters.sport_type) return false;
    if (filters.min_rate !== '' && r.hourly_rate_snapshot < Number(filters.min_rate)) return false;
    if (filters.max_rate !== '' && r.hourly_rate_snapshot > Number(filters.max_rate)) return false;
    if (search && !`${r.user_name} ${r.court_name}`.toLowerCase().includes(search)) return false;
    return true;
  });
}

function EditReservation({ reservation, courts, onClose, onSaved }) {
  const { notify } = useToast();
  const [form, setForm] = useState({ court_id: reservation.court_id, reservation_date: reservation.reservation_date, start: hourOf(reservation.start_time), end: hourOf(reservation.end_time) });
  const [day, setDay] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    setDay(null);
    api.availability(form.court_id, form.reservation_date, 1)
      .then(a => alive && setDay(a.days[0]))
      .catch(err => alive && (notify(err.message, 'error'), setDay({ slots: [] })));
    return () => { alive = false; };
  }, [form.court_id, form.reservation_date, notify]);

  // Las horas de la propia reserva cuentan como libres si no se cambia cancha ni fecha.
  const isOwn = h => form.court_id === reservation.court_id && form.reservation_date === reservation.reservation_date && h >= hourOf(reservation.start_time) && h < hourOf(reservation.end_time);
  const free = (day?.slots || []).filter(s => s.status === 'available' || (s.status === 'booked' && isOwn(hourOf(s.start_time)))).map(s => hourOf(s.start_time));
  const endOptions = [];
  for (let h = form.start; free.includes(h); h += 1) endOptions.push(h + 1);
  const valid = free.includes(form.start) && endOptions.includes(form.end);
  const court = courts.find(c => c.id === form.court_id);

  const save = async e => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.updateReservation(reservation.id, { court_id: form.court_id, reservation_date: form.reservation_date, start_time: hourLabel(form.start), end_time: hourLabel(form.end) });
      notify('Reserva actualizada');
      onSaved();
      onClose();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="Modificar reserva" onClose={onClose} footer={<>
      <button type="button" className="btn btn-ghost" onClick={onClose}>Cancelar</button>
      <button type="submit" form="edit-reservation" className="btn btn-primary" disabled={busy || !valid}>{busy ? 'Guardando…' : 'Guardar cambios'}</button>
    </>}>
      <form id="edit-reservation" className="form-grid" onSubmit={save}>
        <label className="field span-2">
          <span>Cancha</span>
          <select value={form.court_id} onChange={e => setForm({ ...form, court_id: Number(e.target.value) })}>
            {courts.filter(c => c.is_active).map(c => <option key={c.id} value={c.id}>{c.name} · {c.sport_type} · {rate(c.hourly_rate)}</option>)}
          </select>
        </label>
        <label className="field span-2">
          <span>Fecha</span>
          <input type="date" min={today()} value={form.reservation_date} onChange={e => e.target.value && setForm({ ...form, reservation_date: e.target.value })} required />
        </label>
        {!day ? <Loading label="Consultando disponibilidad…" /> : free.length === 0 ? (
          <p className="alert alert-warning span-2">No hay horarios libres para esta cancha y fecha.</p>
        ) : (
          <>
            <label className="field">
              <span>Inicio</span>
              <select value={free.includes(form.start) ? form.start : ''} onChange={e => { const s = Number(e.target.value); setForm({ ...form, start: s, end: s + 1 }); }}>
                {!free.includes(form.start) && <option value="">Elige…</option>}
                {free.map(h => <option key={h} value={h}>{hourLabel(h)}</option>)}
              </select>
            </label>
            <label className="field">
              <span>Fin</span>
              <select value={endOptions.includes(form.end) ? form.end : ''} onChange={e => setForm({ ...form, end: Number(e.target.value) })} disabled={!endOptions.length}>
                {!endOptions.includes(form.end) && <option value="">Elige…</option>}
                {endOptions.map(h => <option key={h} value={h}>{hourLabel(h)}</option>)}
              </select>
            </label>
            {valid && court && <p className="span-2 muted">Nuevo total: <strong>{money((form.end - form.start) * court.hourly_rate)}</strong> ({form.end - form.start} h × {rate(court.hourly_rate)}, tarifa vigente)</p>}
          </>
        )}
      </form>
    </Modal>
  );
}

export default function Reservations({ user, navigate }) {
  const { notify } = useToast();
  const isAdmin = user.role === ROLE_ADMIN;
  const [courts, setCourts] = useState([]);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [reservations, setReservations] = useState(null);
  const [editing, setEditing] = useState(null);
  const [cancelling, setCancelling] = useState(null);

  useEffect(() => {
    api.courts(isAdmin ? { include_inactive: true } : {}).then(setCourts).catch(err => notify(err.message, 'error'));
  }, [isAdmin, notify]);

  const serverKey = `${filters.status}|${filters.court_id}|${filters.start_date}|${filters.end_date}`;
  const load = useCallback(() => {
    api.reservations({ status: filters.status, court_id: filters.court_id, start_date: filters.start_date, end_date: filters.end_date })
      .then(setReservations)
      .catch(err => { setReservations([]); notify(err.message, 'error'); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serverKey, notify]);
  useEffect(() => { load(); }, [load]);

  const courtsById = useMemo(() => Object.fromEntries(courts.map(c => [c.id, c])), [courts]);
  const sports = useMemo(() => [...new Set(courts.map(c => c.sport_type))].sort(), [courts]);
  const visible = useMemo(() => applyClientFilters(reservations || [], filters, courtsById), [reservations, filters, courtsById]);
  const confirmed = visible.filter(r => r.status === 'CONFIRMED');
  const activeFilters = Object.entries(filters).filter(([, v]) => v !== '').length;
  const set = field => e => setFilters({ ...filters, [field]: e.target.value });
  const preset = name => {
    const t = today();
    if (name === 'upcoming') setFilters({ ...filters, start_date: t, end_date: '', status: 'CONFIRMED' });
    if (name === 'month') { const m = monthRange(t); setFilters({ ...filters, start_date: m.start, end_date: m.end }); }
    if (name === 'week') setFilters({ ...filters, start_date: t, end_date: addDays(t, 6) });
  };
  // Los clientes solo pueden cambiar reservas que aún no comienzan (misma regla que el backend).
  const nowStamp = `${today()}T${new Date().toTimeString().slice(0, 5)}`;
  const canChange = r => r.status === 'CONFIRMED' && (isAdmin || `${r.reservation_date}T${r.start_time}` > nowStamp);

  const cancel = async () => {
    try {
      await api.cancelReservation(cancelling.id);
      notify('Reserva cancelada');
      load();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1>{isAdmin ? 'Reservas' : 'Mis reservas'}</h1>
          <p className="muted">{isAdmin ? 'Todas las reservas de la plataforma, con filtros combinables.' : 'Consulta, modifica o cancela tus reservas.'}</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => navigate('horarios')}><Icon name="plus" size={16} /> Nueva reserva</button>
      </div>

      <section className="panel filters-panel" aria-label="Filtros">
        <div className="filters-head">
          <h3 className="panel-title"><Icon name="filter" size={16} /> Filtros avanzados {activeFilters > 0 && <span className="badge">{activeFilters}</span>}</h3>
          <div className="chips">
            <button type="button" className="chip" onClick={() => preset('upcoming')}>Próximas</button>
            <button type="button" className="chip" onClick={() => preset('week')}>Próximos 7 días</button>
            <button type="button" className="chip" onClick={() => preset('month')}>Este mes</button>
            {activeFilters > 0 && <button type="button" className="chip chip-clear" onClick={() => setFilters(EMPTY_FILTERS)}><Icon name="x" size={12} /> Limpiar</button>}
          </div>
        </div>
        <div className="filters-grid">
          <label className="field"><span>Cancha</span>
            <select value={filters.court_id} onChange={set('court_id')}>
              <option value="">Todas</option>
              {courts.map(c => <option key={c.id} value={c.id}>{c.name}{c.is_active ? '' : ' (inactiva)'}</option>)}
            </select>
          </label>
          <label className="field"><span>Deporte</span>
            <select value={filters.sport_type} onChange={set('sport_type')}>
              <option value="">Todos</option>
              {sports.map(s => <option key={s}>{s}</option>)}
            </select>
          </label>
          <label className="field"><span>Desde</span><input type="date" value={filters.start_date} max={filters.end_date || undefined} onChange={set('start_date')} /></label>
          <label className="field"><span>Hasta</span><input type="date" value={filters.end_date} min={filters.start_date || undefined} onChange={set('end_date')} /></label>
          <label className="field"><span>Estado</span>
            <select value={filters.status} onChange={set('status')}>
              <option value="">Todos</option>
              <option value="CONFIRMED">Confirmadas</option>
              <option value="CANCELLED">Canceladas</option>
            </select>
          </label>
          <label className="field"><span>Tarifa mín. ($/h)</span><input type="number" min="0" step="1" value={filters.min_rate} onChange={set('min_rate')} placeholder="0" /></label>
          <label className="field"><span>Tarifa máx. ($/h)</span><input type="number" min="0" step="1" value={filters.max_rate} onChange={set('max_rate')} placeholder="Sin límite" /></label>
          {isAdmin && <label className="field"><span>Cliente o cancha</span><input type="search" value={filters.search} onChange={set('search')} placeholder="Buscar…" /></label>}
        </div>
      </section>

      <div className="summary-strip">
        <span><strong>{visible.length}</strong> reservas</span>
        <span><strong>{confirmed.length}</strong> confirmadas</span>
        <span>Importe confirmado: <strong>{money(confirmed.reduce((sum, r) => sum + r.total_amount, 0))}</strong></span>
      </div>

      {!reservations ? <Loading /> : visible.length === 0 ? (
        <Empty title={reservations.length ? 'Ninguna reserva coincide con los filtros' : 'Aún no hay reservas'}>
          {reservations.length ? 'Prueba quitando algún filtro.' : 'Explora la grilla de horarios para reservar tu primera cancha.'}
        </Empty>
      ) : (
        <div className="table-card">
          <table className="data-table">
            <thead>
              <tr>
                <th>Cancha</th>
                {isAdmin && <th>Cliente</th>}
                <th>Fecha</th>
                <th>Horario</th>
                <th className="num">Tarifa</th>
                <th className="num">Total</th>
                <th>Estado</th>
                <th><span className="sr-only">Acciones</span></th>
              </tr>
            </thead>
            <tbody>
              {visible.map(r => (
                <tr key={r.id}>
                  <td data-label="Cancha"><strong>{r.court_name}</strong><small className="cell-sub">{courtsById[r.court_id]?.sport_type}</small></td>
                  {isAdmin && <td data-label="Cliente">{r.user_name}</td>}
                  <td data-label="Fecha">{formatDate(r.reservation_date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</td>
                  <td data-label="Horario">{r.start_time} – {r.end_time}</td>
                  <td data-label="Tarifa" className="num">{rate(r.hourly_rate_snapshot)}</td>
                  <td data-label="Total" className="num"><strong>{money(r.total_amount)}</strong></td>
                  <td data-label="Estado"><StatusPill status={r.status} /></td>
                  <td className="actions">
                    {canChange(r) && <>
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing(r)}><Icon name="edit" size={14} /> Modificar</button>
                      <button type="button" className="btn btn-ghost btn-sm text-danger" onClick={() => setCancelling(r)}><Icon name="x" size={14} /> Cancelar</button>
                    </>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editing && <EditReservation reservation={editing} courts={courts} onClose={() => setEditing(null)} onSaved={load} />}
      {cancelling && (
        <ConfirmDialog
          title="Cancelar reserva"
          message={`¿Cancelar la reserva de ${cancelling.court_name} el ${formatDate(cancelling.reservation_date)} de ${cancelling.start_time} a ${cancelling.end_time}? La franja quedará libre para otros clientes.`}
          confirmLabel="Sí, cancelar"
          danger
          onConfirm={cancel}
          onClose={() => setCancelling(null)}
        />
      )}
    </div>
  );
}
