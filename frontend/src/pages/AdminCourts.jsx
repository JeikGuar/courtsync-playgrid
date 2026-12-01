import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import { ConfirmDialog, Empty, Icon, Loading, Modal, useToast } from '../components/ui.jsx';
import { DAY_NAMES, DAY_SHORT, HOURS, hourLabel, hourOf, rate, sportIcon } from '../utils.js';

/** Convierte schedules del backend a 7 filas editables. */
export function scheduleRows(schedules = []) {
  return DAY_NAMES.map((_, day) => {
    const s = schedules.find(x => x.day_of_week === day);
    return { day_of_week: day, open: Boolean(s), open_time: s ? hourOf(s.open_time) : 8, close_time: s ? hourOf(s.close_time) : 22 };
  });
}

export function rowsToSchedules(rows) {
  return rows.filter(r => r.open).map(r => ({ day_of_week: r.day_of_week, open_time: hourLabel(r.open_time), close_time: hourLabel(r.close_time) }));
}

export function scheduleErrors(rows) {
  return rows.filter(r => r.open && r.open_time >= r.close_time).map(r => `${DAY_NAMES[r.day_of_week]}: la apertura debe ser antes del cierre`);
}

function ScheduleEditor({ rows, onChange }) {
  const update = (day, patch) => onChange(rows.map(r => (r.day_of_week === day ? { ...r, ...patch } : r)));
  const copyFirst = () => {
    const first = rows.find(r => r.open) || rows[0];
    onChange(rows.map(r => ({ ...r, open: true, open_time: first.open_time, close_time: first.close_time })));
  };
  return (
    <div className="schedule-editor">
      <div className="schedule-editor-head">
        <span>Horario semanal</span>
        <button type="button" className="link" onClick={copyFirst}>Aplicar el primer horario a toda la semana</button>
      </div>
      {rows.map(r => {
        const invalid = r.open && r.open_time >= r.close_time;
        return (
          <div key={r.day_of_week} className={`schedule-row ${r.open ? '' : 'closed'} ${invalid ? 'invalid' : ''}`}>
            <label className="switch">
              <input type="checkbox" checked={r.open} onChange={e => update(r.day_of_week, { open: e.target.checked })} />
              <span className="switch-track" aria-hidden="true" />
              <span className="switch-label">{DAY_NAMES[r.day_of_week]}</span>
            </label>
            {r.open ? (
              <div className="schedule-times">
                <select aria-label={`Apertura ${DAY_NAMES[r.day_of_week]}`} value={r.open_time} onChange={e => update(r.day_of_week, { open_time: Number(e.target.value) })}>
                  {HOURS.slice(0, 23).map(h => <option key={h} value={h}>{hourLabel(h)}</option>)}
                </select>
                <span>a</span>
                <select aria-label={`Cierre ${DAY_NAMES[r.day_of_week]}`} value={r.close_time} onChange={e => update(r.day_of_week, { close_time: Number(e.target.value) })}>
                  {HOURS.slice(1).map(h => <option key={h} value={h}>{hourLabel(h)}</option>)}
                </select>
                <small className="muted">{Math.max(0, r.close_time - r.open_time)} h</small>
              </div>
            ) : <span className="muted small">Cerrado</span>}
          </div>
        );
      })}
    </div>
  );
}

const EMPTY_COURT = { name: '', sport_type: '', description: '', hourly_rate: '', is_active: true };

function CourtForm({ court, sports, onClose, onSaved }) {
  const { notify } = useToast();
  const isNew = !court;
  const [form, setForm] = useState(court ? { name: court.name, sport_type: court.sport_type, description: court.description || '', hourly_rate: court.hourly_rate, is_active: court.is_active } : EMPTY_COURT);
  const [rows, setRows] = useState(scheduleRows(court ? court.schedules : DAY_NAMES.map((_, d) => ({ day_of_week: d, open_time: '06:00', close_time: '22:00' }))));
  const [busy, setBusy] = useState(false);
  const errors = scheduleErrors(rows);
  const set = field => e => setForm({ ...form, [field]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  const save = async e => {
    e.preventDefault();
    setBusy(true);
    const payload = { ...form, hourly_rate: Number(form.hourly_rate), description: form.description || null };
    try {
      if (isNew) {
        await api.createCourt({ ...payload, schedules: rowsToSchedules(rows) });
      } else {
        await api.updateCourt(court.id, payload);
        await api.replaceSchedules(court.id, rowsToSchedules(rows));
      }
      notify(isNew ? 'Cancha creada' : 'Cancha actualizada');
      onSaved();
      onClose();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={isNew ? 'Nueva cancha' : `Editar ${court.name}`} onClose={onClose} wide footer={<>
      <button type="button" className="btn btn-ghost" onClick={onClose}>Cancelar</button>
      <button type="submit" form="court-form" className="btn btn-primary" disabled={busy || errors.length > 0}>{busy ? 'Guardando…' : 'Guardar'}</button>
    </>}>
      <form id="court-form" className="court-form" onSubmit={save}>
        <div className="form-grid">
          <label className="field span-2"><span>Nombre</span><input value={form.name} onChange={set('name')} minLength={2} maxLength={100} required /></label>
          <label className="field"><span>Deporte</span>
            <input value={form.sport_type} onChange={set('sport_type')} list="sport-options" minLength={2} maxLength={60} required />
            <datalist id="sport-options">{sports.map(s => <option key={s} value={s} />)}</datalist>
          </label>
          <label className="field"><span>Tarifa por hora ($)</span><input type="number" min="0.01" step="0.01" value={form.hourly_rate} onChange={set('hourly_rate')} required /></label>
          <label className="field span-2"><span>Descripción</span><textarea rows="2" value={form.description} onChange={set('description')} /></label>
          <label className="checkbox span-2"><input type="checkbox" checked={form.is_active} onChange={set('is_active')} /><span>Cancha activa (visible y reservable)</span></label>
          {!isNew && <p className="span-2 muted small">Cambiar la tarifa no altera las reservas existentes: cada una conserva la tarifa con la que se confirmó.</p>}
        </div>
        <ScheduleEditor rows={rows} onChange={setRows} />
        {errors.length > 0 && <div className="alert alert-error" role="alert">{errors.join('. ')}</div>}
      </form>
    </Modal>
  );
}

export default function AdminCourts() {
  const { notify } = useToast();
  const [courts, setCourts] = useState(null);
  const [editing, setEditing] = useState(undefined); // undefined: cerrado, null: nueva, objeto: edición
  const [deactivating, setDeactivating] = useState(null);
  const [showInactive, setShowInactive] = useState(true);

  const load = useCallback(() => {
    api.courts({ include_inactive: true }).then(setCourts).catch(err => { setCourts([]); notify(err.message, 'error'); });
  }, [notify]);
  useEffect(() => { load(); }, [load]);

  const sports = [...new Set((courts || []).map(c => c.sport_type))].sort();
  const visible = (courts || []).filter(c => showInactive || c.is_active);

  const reactivate = async court => {
    try {
      await api.updateCourt(court.id, { name: court.name, sport_type: court.sport_type, description: court.description, hourly_rate: court.hourly_rate, is_active: true });
      notify(`${court.name} reactivada`);
      load();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const deactivate = async () => {
    try {
      await api.deactivateCourt(deactivating.id);
      notify(`${deactivating.name} desactivada`);
      load();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1>Canchas y horarios</h1>
          <p className="muted">Crea, edita o desactiva canchas y define su horario semanal de apertura.</p>
        </div>
        <div className="head-actions">
          <label className="checkbox"><input type="checkbox" checked={showInactive} onChange={e => setShowInactive(e.target.checked)} /><span>Mostrar inactivas</span></label>
          <button type="button" className="btn btn-primary" onClick={() => setEditing(null)}><Icon name="plus" size={16} /> Nueva cancha</button>
        </div>
      </div>

      {!courts ? <Loading /> : visible.length === 0 ? <Empty title="No hay canchas">Crea la primera con “Nueva cancha”.</Empty> : (
        <div className="court-admin-grid">
          {visible.map(c => (
            <article key={c.id} className={`court-admin-card ${c.is_active ? '' : 'inactive'}`}>
              <header>
                <span className="court-emoji" aria-hidden="true">{sportIcon(c.sport_type)}</span>
                <div>
                  <h3>{c.name}</h3>
                  <small className="muted">{c.sport_type}</small>
                </div>
                <span className={`pill ${c.is_active ? 'pill-green' : 'pill-gray'}`}>{c.is_active ? 'Activa' : 'Inactiva'}</span>
              </header>
              {c.description && <p className="muted small">{c.description}</p>}
              <div className="court-rate">{rate(c.hourly_rate)}</div>
              <ul className="week-hours" aria-label="Horario semanal">
                {DAY_SHORT.map((d, i) => {
                  const s = c.schedules.find(x => x.day_of_week === i);
                  return <li key={d} className={s ? '' : 'closed'}><span>{d}</span><small>{s ? `${s.open_time.slice(0, 2)}–${s.close_time.slice(0, 2)} h` : 'Cerrado'}</small></li>;
                })}
              </ul>
              <footer>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing(c)}><Icon name="edit" size={14} /> Editar y horarios</button>
                {c.is_active
                  ? <button type="button" className="btn btn-ghost btn-sm text-danger" onClick={() => setDeactivating(c)}>Desactivar</button>
                  : <button type="button" className="btn btn-ghost btn-sm" onClick={() => reactivate(c)}><Icon name="refresh" size={14} /> Reactivar</button>}
              </footer>
            </article>
          ))}
        </div>
      )}

      {editing !== undefined && <CourtForm court={editing} sports={sports} onClose={() => setEditing(undefined)} onSaved={load} />}
      {deactivating && (
        <ConfirmDialog
          title="Desactivar cancha"
          message={`${deactivating.name} dejará de mostrarse y no podrá reservarse. Las reservas existentes y su historial se conservan. Puedes reactivarla cuando quieras.`}
          confirmLabel="Desactivar"
          danger
          onConfirm={deactivate}
          onClose={() => setDeactivating(null)}
        />
      )}
    </div>
  );
}
