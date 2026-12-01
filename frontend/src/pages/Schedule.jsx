import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../api.js';
import { Empty, Icon, Loading, useToast } from '../components/ui.jsx';
import {
  DAY_SHORT, addDays, calendarMatrix, capitalize, formatDate, formatLongDate, hourLabel, hourRows, money, nextSelection, parseISODate, rate,
  selectionIsBookable, slotState, sportIcon, startOfWeek, today,
} from '../utils.js';

const CELL_TEXT = {
  available: 'Disponible',
  selected: 'Seleccionado',
  booked: 'Ocupado',
  mine: 'Tu reserva',
  past: 'No disponible',
  closed: 'Cerrado',
};

function MiniCalendar({ selected, onSelect }) {
  const [month, setMonth] = useState(selected.slice(0, 8) + '01');
  useEffect(() => setMonth(selected.slice(0, 8) + '01'), [selected]);
  const shift = n => {
    const d = parseISODate(month);
    d.setMonth(d.getMonth() + n);
    setMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`);
  };
  const week = startOfWeek(selected);
  const now = today();
  return (
    <div className="mini-calendar">
      <div className="mini-cal-head">
        <button type="button" className="icon-btn" aria-label="Mes anterior" onClick={() => shift(-1)}><Icon name="left" size={16} /></button>
        <strong>{capitalize(formatDate(month, { month: 'long', year: 'numeric' }))}</strong>
        <button type="button" className="icon-btn" aria-label="Mes siguiente" onClick={() => shift(1)}><Icon name="right" size={16} /></button>
      </div>
      <div className="mini-cal-grid" role="grid" aria-label="Calendario">
        {DAY_SHORT.map(d => <span key={d} className="mini-cal-dow">{d.slice(0, 2)}</span>)}
        {calendarMatrix(month).flat().map(day => {
          const classes = ['mini-cal-day'];
          if (day.slice(0, 7) !== month.slice(0, 7)) classes.push('other-month');
          if (day >= week && day <= addDays(week, 6)) classes.push('in-week');
          if (day === selected) classes.push('selected');
          if (day === now) classes.push('today');
          return (
            <button key={day} type="button" className={classes.join(' ')} onClick={() => onSelect(day)} aria-label={formatLongDate(day)} aria-pressed={day === selected}>
              {Number(day.slice(8))}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function SlotCell({ state, price, onClick, label }) {
  const clickable = state === 'available' || state === 'selected';
  return (
    <button type="button" className={`slot slot-${state}`} disabled={!clickable} onClick={onClick} aria-pressed={state === 'selected'} aria-label={label}>
      <span>{CELL_TEXT[state]}</span>
      {(state === 'available' || state === 'selected') && <small>{rate(price)}</small>}
      {state === 'selected' && <Icon name="check" size={14} className="slot-check" />}
    </button>
  );
}

export default function Schedule({ user }) {
  const { notify } = useToast();
  const [courts, setCourts] = useState(null);
  const [selectedDate, setSelectedDate] = useState(today());
  const [sports, setSports] = useState([]);
  const [maxRate, setMaxRate] = useState('');
  const [mode, setMode] = useState('week');
  const [activeCourtId, setActiveCourtId] = useState(null);
  const [availability, setAvailability] = useState({});
  const [mine, setMine] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selection, setSelection] = useState(null);
  const [busy, setBusy] = useState(false);
  const weekStart = startOfWeek(selectedDate);
  const weekDates = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)), [weekStart]);

  useEffect(() => {
    api.courts().then(setCourts).catch(err => { setCourts([]); notify(err.message, 'error'); });
  }, [notify]);

  const allSports = useMemo(() => [...new Set((courts || []).map(c => c.sport_type))].sort(), [courts]);
  const highestRate = useMemo(() => Math.max(0, ...(courts || []).map(c => c.hourly_rate)), [courts]);
  const filtered = useMemo(
    () => (courts || []).filter(c => (!sports.length || sports.includes(c.sport_type)) && (!maxRate || c.hourly_rate <= Number(maxRate))),
    [courts, sports, maxRate],
  );
  const filteredKey = filtered.map(c => c.id).join(',');
  const activeCourt = filtered.find(c => c.id === activeCourtId) || filtered[0];

  const load = useCallback(async () => {
    if (!filtered.length) { setAvailability({}); return; }
    setLoading(true);
    try {
      const [results, reservations] = await Promise.all([
        Promise.all(filtered.map(c => api.availability(c.id, weekStart, 7))),
        api.reservations({ start_date: weekStart, end_date: addDays(weekStart, 6), status: 'CONFIRMED' }),
      ]);
      setAvailability(Object.fromEntries(results.map(r => [r.court_id, r])));
      setMine(reservations.filter(r => r.user_id === user.id));
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filteredKey, weekStart, user.id, notify]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { setSelection(null); }, [weekStart, filteredKey]);

  const pickDate = date => setSelectedDate(date);
  const toggleSport = sport => setSports(list => (list.includes(sport) ? list.filter(s => s !== sport) : [...list, sport]));

  const dayOf = (courtId, date) => availability[courtId]?.days.find(d => d.date === date);
  const cellState = (court, date, hour) => {
    if (selection && selection.courtId === court.id && selection.date === date && hour >= selection.start && hour < selection.end) return 'selected';
    return slotState(dayOf(court.id, date), hour, mine, court.id);
  };
  const clickCell = (court, date, hour) => setSelection(sel => nextSelection(sel, court.id, date, hour));

  // Columnas de la grilla: 7 días de una cancha (semana) o todas las canchas filtradas en un día.
  const columns = mode === 'week'
    ? (activeCourt ? weekDates.map(date => ({ key: date, court: activeCourt, date, title: capitalize(formatDate(date, { weekday: 'long' })), subtitle: formatDate(date, { day: 'numeric', month: 'short' }) })) : [])
    : filtered.map(court => ({ key: court.id, court, date: selectedDate, title: court.name, subtitle: `${court.sport_type} · ${rate(court.hourly_rate)}` }));
  const rows = hourRows(columns.map(c => dayOf(c.court.id, c.date)).filter(Boolean));

  const selectedCourt = selection && (courts || []).find(c => c.id === selection.courtId);
  const selectedDay = selection && dayOf(selection.courtId, selection.date);
  const hours = selection ? selection.end - selection.start : 0;
  const bookable = selectionIsBookable(selection, selectedDay);

  const confirm = async () => {
    setBusy(true);
    try {
      const reservation = await api.createReservation({
        court_id: selection.courtId,
        reservation_date: selection.date,
        start_time: hourLabel(selection.start),
        end_time: hourLabel(selection.end),
      });
      notify(`Reserva confirmada: ${reservation.court_name}, ${formatDate(reservation.reservation_date)} ${reservation.start_time}–${reservation.end_time}`);
      setSelection(null);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
      load();
    }
  };

  if (!courts) return <Loading label="Cargando canchas…" />;

  return (
    <div className="schedule-layout">
      <aside className="schedule-sidebar">
        <section className="panel">
          <MiniCalendar selected={selectedDate} onSelect={pickDate} />
        </section>

        <section className="panel">
          <h3 className="panel-title"><Icon name="filter" size={16} /> Filtrar canchas</h3>
          <fieldset className="check-list">
            <legend className="sr-only">Tipo de deporte</legend>
            {allSports.map(sport => (
              <label key={sport} className="checkbox">
                <input type="checkbox" checked={sports.includes(sport)} onChange={() => toggleSport(sport)} />
                <span>{sportIcon(sport)} {sport}</span>
              </label>
            ))}
          </fieldset>
          <label className="field field-compact">
            <span>Tarifa máxima {maxRate ? <strong>{rate(maxRate)}</strong> : <em>sin límite</em>}</span>
            <input type="range" min="0" max={Math.ceil(highestRate)} step="1" value={maxRate || Math.ceil(highestRate)} onChange={e => setMaxRate(Number(e.target.value) >= highestRate ? '' : e.target.value)} aria-label="Tarifa máxima por hora" />
          </label>
          {(sports.length > 0 || maxRate) && <button type="button" className="link" onClick={() => { setSports([]); setMaxRate(''); }}>Limpiar filtros</button>}
        </section>

        <section className="panel booking-panel" aria-live="polite">
          <h3 className="panel-title"><Icon name="clock" size={16} /> Detalle de la reserva</h3>
          {selection && selectedCourt ? (
            <>
              <dl className="booking-summary">
                <div><dt>Cancha</dt><dd>{selectedCourt.name}</dd></div>
                <div><dt>Fecha</dt><dd>{formatLongDate(selection.date)}</dd></div>
                <div><dt>Horario</dt><dd>{hourLabel(selection.start)} – {hourLabel(selection.end)}</dd></div>
                <div><dt>Duración</dt><dd>{hours} {hours === 1 ? 'hora' : 'horas'} × {rate(selectedCourt.hourly_rate)}</dd></div>
                <div className="total"><dt>Total</dt><dd>{money(hours * selectedCourt.hourly_rate)}</dd></div>
              </dl>
              <button type="button" className="btn btn-primary btn-block" onClick={confirm} disabled={busy || !bookable}>{busy ? 'Reservando…' : 'Confirmar reserva'}</button>
              <button type="button" className="btn btn-ghost btn-block" onClick={() => setSelection(null)}>Limpiar selección</button>
            </>
          ) : (
            <p className="muted small">Pulsa un bloque <strong className="text-green">Disponible</strong> para seleccionarlo. Pulsa bloques contiguos para reservar varias horas seguidas.</p>
          )}
        </section>
      </aside>

      <section className="schedule-main">
        <div className="schedule-toolbar">
          <div className="segmented" role="tablist" aria-label="Vista">
            <button type="button" role="tab" aria-selected={mode === 'week'} className={mode === 'week' ? 'active' : ''} onClick={() => setMode('week')}><Icon name="calendar" size={16} /> Semana por cancha</button>
            <button type="button" role="tab" aria-selected={mode === 'day'} className={mode === 'day' ? 'active' : ''} onClick={() => setMode('day')}><Icon name="court" size={16} /> Día por canchas</button>
          </div>
          <div className="week-nav">
            <button type="button" className="icon-btn" aria-label={mode === 'week' ? 'Semana anterior' : 'Día anterior'} onClick={() => pickDate(addDays(selectedDate, mode === 'week' ? -7 : -1))}><Icon name="left" /></button>
            <strong>{mode === 'week' ? `${formatDate(weekStart, { day: 'numeric', month: 'short' })} – ${formatDate(addDays(weekStart, 6), { day: 'numeric', month: 'short', year: 'numeric' })}` : formatLongDate(selectedDate)}</strong>
            <button type="button" className="icon-btn" aria-label={mode === 'week' ? 'Semana siguiente' : 'Día siguiente'} onClick={() => pickDate(addDays(selectedDate, mode === 'week' ? 7 : 1))}><Icon name="right" /></button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => pickDate(today())}>Hoy</button>
          </div>
        </div>

        {mode === 'week' && filtered.length > 0 && (
          <div className="court-tabs" role="tablist" aria-label="Cancha">
            {filtered.map(c => (
              <button key={c.id} type="button" role="tab" aria-selected={activeCourt?.id === c.id} className={`court-tab ${activeCourt?.id === c.id ? 'active' : ''}`} onClick={() => setActiveCourtId(c.id)}>
                <span aria-hidden="true">{sportIcon(c.sport_type)}</span>
                <span><strong>{c.name}</strong><small>{c.sport_type} · {rate(c.hourly_rate)}</small></span>
              </button>
            ))}
          </div>
        )}

        <div className="legend" aria-label="Leyenda">
          {['available', 'selected', 'mine', 'booked', 'past'].map(s => <span key={s} className={`legend-item legend-${s}`}><i aria-hidden="true" />{CELL_TEXT[s]}</span>)}
        </div>

        {!filtered.length ? (
          <Empty title="No hay canchas con estos filtros">Ajusta el deporte o la tarifa máxima.</Empty>
        ) : loading && !Object.keys(availability).length ? (
          <Loading label="Cargando disponibilidad…" />
        ) : !rows.length ? (
          <Empty title={mode === 'week' ? 'La cancha no abre esta semana' : 'Ninguna cancha abre este día'}>Prueba con otra fecha.</Empty>
        ) : (
          <div className={`grid-scroll ${loading ? 'is-loading' : ''}`}>
            <table className="slot-grid" style={{ '--cols': columns.length }}>
              <thead>
                <tr>
                  <th scope="col" className="corner"><span className="sr-only">Hora</span></th>
                  {columns.map(col => (
                    <th key={col.key} scope="col" className={col.date === today() && mode === 'week' ? 'is-today' : ''}>
                      {mode === 'week' ? (
                        <button type="button" className="col-head-btn" onClick={() => { pickDate(col.date); setMode('day'); }} title="Ver todas las canchas este día">
                          <strong>{col.title}</strong><small>{col.subtitle}</small>
                        </button>
                      ) : (
                        <><strong>{col.title}</strong><small>{col.subtitle}</small></>
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map(hour => (
                  <tr key={hour}>
                    <th scope="row" className="hour-cell">{hourLabel(hour)}</th>
                    {columns.map(col => {
                      const state = cellState(col.court, col.date, hour);
                      return (
                        <td key={col.key}>
                          <SlotCell
                            state={state}
                            price={col.court.hourly_rate}
                            onClick={() => clickCell(col.court, col.date, hour)}
                            label={`${col.court.name}, ${formatLongDate(col.date)}, ${hourLabel(hour)}: ${CELL_TEXT[state]}`}
                          />
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
