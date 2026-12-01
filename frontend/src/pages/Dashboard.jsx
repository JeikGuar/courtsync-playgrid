import { useEffect, useMemo, useState } from 'react';
import { api } from '../api.js';
import { BarChart, Empty, Icon, Loading, StatusPill, useToast } from '../components/ui.jsx';
import { addDays, formatDate, money, monthRange, percent, today } from '../utils.js';

const METRICS = {
  reservations: { label: 'Reservas', format: v => String(Math.round(v)), integer: true },
  hours: { label: 'Horas', format: v => `${Math.round(v * 10) / 10} h` },
  revenue: { label: 'Ingresos', format: v => (v >= 1000 ? `$${(v / 1000).toFixed(1)}k` : `$${Math.round(v)}`) },
};

function timeAgo(iso) {
  const minutes = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (minutes < 1) return 'hace un momento';
  if (minutes < 60) return `hace ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `hace ${hours} h`;
  return `hace ${Math.round(hours / 24)} d`;
}

function Kpi({ label, value, extra, children }) {
  return (
    <div className="kpi">
      <span className="kpi-label">{label}</span>
      <div className="kpi-value">{value}{extra && <span className="kpi-extra">{extra}</span>}</div>
      {children}
    </div>
  );
}

export default function Dashboard() {
  const { notify } = useToast();
  const month = monthRange(today());
  // Por defecto: última semana y próximos 30 días (la mayoría de reservas son futuras).
  const defaultRange = { start_date: addDays(today(), -7), end_date: addDays(today(), 30), court_id: '', sport_type: '' };
  const [filters, setFilters] = useState(defaultRange);
  const [courts, setCourts] = useState([]);
  const [report, setReport] = useState(null);
  const [recent, setRecent] = useState([]);
  const [metric, setMetric] = useState('reservations');
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    api.courts({ include_inactive: true }).then(setCourts).catch(() => {});
    api.reservations().then(list => setRecent([...list].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 6))).catch(() => {});
  }, []);

  useEffect(() => {
    if (filters.start_date && filters.end_date && filters.start_date > filters.end_date) return;
    let alive = true;
    api.reportSummary(filters).then(r => alive && setReport(r)).catch(err => notify(err.message, 'error'));
    return () => { alive = false; };
  }, [filters, notify]);

  const sports = useMemo(() => [...new Set(courts.map(c => c.sport_type))].sort(), [courts]);
  const set = field => e => setFilters({ ...filters, [field]: e.target.value });

  const exportCsv = async () => {
    setExporting(true);
    try {
      const filename = await api.downloadReservationsCsv(filters);
      notify(`CSV descargado: ${filename}`);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setExporting(false);
    }
  };

  const m = METRICS[metric];
  const byDay = (report?.by_day || []).map(d => ({ key: d.date, label: String(Number(d.date.slice(8))), title: formatDate(d.date), value: d[metric] }));
  const byWeekday = (report?.by_weekday || []).map(d => ({ key: d.day_of_week, label: d.label, value: d[metric] }));
  const topCourts = [...(report?.courts || [])].sort((a, b) => b.occupancy_rate - a.occupancy_rate);

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1>Dashboard de utilización</h1>
          <p className="muted">Ocupación, ingresos y actividad de las canchas en el periodo seleccionado.</p>
        </div>
        <button type="button" className="btn btn-outline" onClick={exportCsv} disabled={exporting}>
          <Icon name="download" size={16} /> {exporting ? 'Exportando…' : 'Exportar CSV'}
        </button>
      </div>

      <section className="panel filters-inline" aria-label="Filtros del reporte">
        <label className="field"><span>Desde</span><input type="date" value={filters.start_date} max={filters.end_date} onChange={set('start_date')} required /></label>
        <label className="field"><span>Hasta</span><input type="date" value={filters.end_date} min={filters.start_date} onChange={set('end_date')} required /></label>
        <label className="field"><span>Cancha</span>
          <select value={filters.court_id} onChange={set('court_id')}>
            <option value="">Todas</option>
            {courts.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <label className="field"><span>Deporte</span>
          <select value={filters.sport_type} onChange={set('sport_type')}>
            <option value="">Todos</option>
            {sports.map(s => <option key={s}>{s}</option>)}
          </select>
        </label>
        <div className="chips">
          <button type="button" className="chip" onClick={() => setFilters(defaultRange)}>Próximos 30 días</button>
          <button type="button" className="chip" onClick={() => setFilters({ ...filters, start_date: month.start, end_date: month.end })}>Este mes</button>
        </div>
      </section>

      {!report ? <Loading label="Calculando reporte…" /> : (
        <>
          <div className="kpi-grid">
            <Kpi label="Reservas confirmadas" value={report.total_reservations} extra={report.cancelled_reservations ? `${report.cancelled_reservations} canceladas` : null} />
            <Kpi label="Utilización" value={percent(report.occupancy_rate)}>
              <small className="muted">{report.usage_hours} h de {report.available_hours} h disponibles</small>
              <div className="progress" role="progressbar" aria-valuenow={Math.round(report.occupancy_rate * 100)} aria-valuemin="0" aria-valuemax="100" aria-label="Utilización">
                <span style={{ width: `${Math.min(100, report.occupancy_rate * 100)}%` }} />
              </div>
            </Kpi>
            <Kpi label="Ingresos activos" value={money(report.total_revenue)}>
              <small className="muted">{report.total_reservations ? `Ticket medio ${money(report.total_revenue / report.total_reservations)}` : 'Sin reservas en el periodo'}</small>
            </Kpi>
            <Kpi label="Canchas en el reporte" value={report.courts.length}>
              <small className="muted">{report.courts.filter(c => c.reservations > 0).length} con reservas</small>
            </Kpi>
          </div>

          <div className="dashboard-grid">
            <section className="panel chart-panel">
              <div className="panel-head">
                <h3>Historial por día</h3>
                <label className="select-compact">
                  <span className="sr-only">Métrica</span>
                  <select value={metric} onChange={e => setMetric(e.target.value)}>
                    {Object.entries(METRICS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                  </select>
                </label>
              </div>
              <BarChart data={byDay} format={m.format} integer={m.integer} label={`${m.label} por día`} />
            </section>

            <section className="panel activity-panel">
              <h3>Actividad reciente</h3>
              {recent.length === 0 ? <p className="muted small">Todavía no hay reservas.</p> : (
                <ul className="activity">
                  {recent.map(r => (
                    <li key={r.id}>
                      <span className={`activity-dot ${r.status === 'CONFIRMED' ? 'green' : 'gray'}`} aria-hidden="true" />
                      <div>
                        <strong>{r.user_name}</strong> · {r.court_name}
                        <small>{formatDate(r.reservation_date)} {r.start_time}–{r.end_time} · {timeAgo(r.created_at)}</small>
                      </div>
                      <StatusPill status={r.status} />
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="panel chart-panel">
              <div className="panel-head"><h3>{m.label} por día de la semana</h3></div>
              <BarChart data={byWeekday} format={m.format} integer={m.integer} height={220} label={`${m.label} por día de la semana`} />
            </section>

            <section className="panel">
              <h3>Ocupación por cancha</h3>
              {topCourts.length === 0 ? <Empty title="Sin canchas para estos filtros" /> : (
                <ul className="court-bars">
                  {topCourts.map(c => (
                    <li key={c.court_id}>
                      <div className="court-bar-head">
                        <span><strong>{c.court}</strong> <small className="muted">{c.sport_type}</small></span>
                        <span>{percent(c.occupancy_rate)}</span>
                      </div>
                      <div className="progress"><span style={{ width: `${Math.min(100, c.occupancy_rate * 100)}%` }} /></div>
                      <small className="muted">{c.reservations} reservas · {c.hours} h · {money(c.revenue)}</small>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
