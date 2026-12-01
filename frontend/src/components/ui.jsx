import { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from 'react';

// ---------- Marca ----------
export function Logo({ size = 34, subtitle }) {
  return (
    <span className="logo">
      <img src="/assets/logo-mark.png" width={size} height={size} alt="" aria-hidden="true" />
      <span className="logo-text">
        <span className="logo-name">PlayGrid</span>
        {subtitle && <span className="logo-sub">{subtitle}</span>}
      </span>
    </span>
  );
}

// ---------- Iconos (SVG en línea, heredan currentColor) ----------
const PATHS = {
  calendar: 'M7 3v3M17 3v3M4 9h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z',
  list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  court: 'M3 5h18v14H3zM12 5v14M3 12h18M7.5 9.5a3.5 3.5 0 0 0 0 5M16.5 9.5a3.5 3.5 0 0 1 0 5',
  users: 'M16 20v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 20v-1a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75',
  download: 'M12 3v12M7 10l5 5 5-5M5 21h14',
  logout: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
  check: 'M5 12l5 5L20 7',
  x: 'M6 6l12 12M18 6L6 18',
  left: 'M15 18l-6-6 6-6',
  right: 'M9 18l6-6-6-6',
  plus: 'M12 5v14M5 12h14',
  edit: 'M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4',
  filter: 'M3 5h18l-7 8v6l-4 2v-8L3 5z',
  clock: 'M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z',
  refresh: 'M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7',
};

export function Icon({ name, size = 18, className = '' }) {
  return (
    <svg className={`icon ${className}`} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}

// ---------- Avisos ----------
const ToastContext = createContext({ notify: () => {} });

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const dismiss = useCallback(id => setToasts(list => list.filter(t => t.id !== id)), []);
  const notify = useCallback((message, type = 'success') => {
    const id = Math.random().toString(36).slice(2);
    setToasts(list => [...list.slice(-3), { id, message, type }]);
    setTimeout(() => dismiss(id), type === 'error' ? 6000 : 3500);
  }, [dismiss]);
  return (
    <ToastContext.Provider value={{ notify }}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map(t => (
          <div key={t.id} className={`toast toast-${t.type}`}>
            <Icon name={t.type === 'error' ? 'x' : 'check'} size={16} />
            <span>{t.message}</span>
            <button type="button" className="icon-btn" aria-label="Cerrar aviso" onClick={() => dismiss(t.id)}><Icon name="x" size={14} /></button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);

// ---------- Modal ----------
export function Modal({ title, onClose, children, footer, wide = false }) {
  const titleId = useId();
  const ref = useRef(null);
  useEffect(() => {
    const onKey = e => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    ref.current?.querySelector('input, select, textarea, button')?.focus();
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="modal-backdrop" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${wide ? 'modal-wide' : ''}`} role="dialog" aria-modal="true" aria-labelledby={titleId} ref={ref}>
        <header className="modal-header">
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="icon-btn" aria-label="Cerrar" onClick={onClose}><Icon name="x" /></button>
        </header>
        <div className="modal-body">{children}</div>
        {footer && <footer className="modal-footer">{footer}</footer>}
      </div>
    </div>
  );
}

export function ConfirmDialog({ title, message, confirmLabel = 'Confirmar', danger = false, onConfirm, onClose }) {
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try { await onConfirm(); onClose(); } finally { setBusy(false); }
  };
  return (
    <Modal title={title} onClose={onClose} footer={<>
      <button type="button" className="btn btn-ghost" onClick={onClose}>Volver</button>
      <button type="button" className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`} onClick={run} disabled={busy}>{busy ? 'Procesando…' : confirmLabel}</button>
    </>}>
      <p>{message}</p>
    </Modal>
  );
}

// ---------- Estados ----------
export function StatusPill({ status }) {
  return <span className={`pill ${status === 'CONFIRMED' ? 'pill-green' : 'pill-gray'}`}>{status === 'CONFIRMED' ? 'Confirmada' : 'Cancelada'}</span>;
}

export function Loading({ label = 'Cargando…' }) {
  return <div className="loading" role="status"><span className="spinner" aria-hidden="true" />{label}</div>;
}

export function Empty({ title, children }) {
  return (
    <div className="empty">
      <strong>{title}</strong>
      {children && <p>{children}</p>}
    </div>
  );
}

// ---------- Gráfica de barras (SVG sin dependencias) ----------
/** Marcas del eje Y "redondas" (1, 2, 5 × 10^n); con `integer` nunca hay pasos fraccionarios. */
export function niceTicks(maxValue, integer = false, count = 4) {
  const raw = Math.max(maxValue, integer ? count : 0) / count || 1;
  const exp = 10 ** Math.floor(Math.log10(raw));
  const n = raw / exp;
  let step = (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * exp;
  if (integer) step = Math.max(1, Math.ceil(step));
  return Array.from({ length: count + 1 }, (_, i) => i * step);
}

function useElementWidth(fallback = 640) {
  const ref = useRef(null);
  const [width, setWidth] = useState(fallback);
  useEffect(() => {
    if (!ref.current || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width) || fallback));
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [fallback]);
  return [ref, width];
}

export function BarChart({ data, format = v => v, height = 240, label, integer = false }) {
  const [ref, containerWidth] = useElementWidth();
  const width = Math.max(containerWidth, data.length * 22, 280);
  const pad = { top: 12, right: 8, bottom: 28, left: 48 };
  const ticks = niceTicks(Math.max(0, ...data.map(d => d.value)), integer);
  const max = ticks[ticks.length - 1];
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const band = innerW / Math.max(1, data.length);
  const barW = Math.min(40, band * 0.62);
  const labelEvery = Math.ceil(data.length / Math.max(4, Math.floor(innerW / 44)));
  return (
    <div className="chart-scroll" ref={ref}>
      <svg className="bar-chart" width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label}>
        {ticks.map(t => {
          const y = pad.top + innerH - (t / max) * innerH;
          return (
            <g key={t}>
              <line x1={pad.left} x2={width - pad.right} y1={y} y2={y} className="grid-line" />
              <text x={pad.left - 8} y={y + 4} textAnchor="end" className="axis-label">{format(t)}</text>
            </g>
          );
        })}
        {data.map((d, i) => {
          const h = (d.value / max) * innerH;
          const x = pad.left + i * band + (band - barW) / 2;
          return (
            <g key={d.key ?? d.label}>
              <rect x={x} y={pad.top + innerH - h} width={barW} height={Math.max(h, d.value ? 2 : 0)} rx="4" className="bar">
                <title>{`${d.title ?? d.label}: ${format(d.value)}`}</title>
              </rect>
              {i % labelEvery === 0 && <text x={x + barW / 2} y={height - 8} textAnchor="middle" className="axis-label">{d.label}</text>}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
