export const ROLE_ADMIN = 'administrador';
export const ROLE_CLIENT = 'cliente';
export const DAY_NAMES = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
export const DAY_SHORT = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
export const STATUS_LABEL = { CONFIRMED: 'Confirmada', CANCELLED: 'Cancelada' };

// ---------- Fechas (siempre en hora local, formato ISO YYYY-MM-DD) ----------
export function toISODate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseISODate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(iso, days) {
  const date = parseISODate(iso);
  date.setDate(date.getDate() + days);
  return toISODate(date);
}

/** Índice de día igual al backend: 0 = lunes … 6 = domingo. */
export function weekdayIndex(iso) {
  return (parseISODate(iso).getDay() + 6) % 7;
}

export function startOfWeek(iso) {
  return addDays(iso, -weekdayIndex(iso));
}

export function today() {
  return toISODate(new Date());
}

export function monthRange(iso) {
  const date = parseISODate(iso);
  return {
    start: toISODate(new Date(date.getFullYear(), date.getMonth(), 1)),
    end: toISODate(new Date(date.getFullYear(), date.getMonth() + 1, 0)),
  };
}

export const capitalize = text => (text ? text[0].toUpperCase() + text.slice(1) : text);

export function formatDate(iso, options = { weekday: 'short', day: 'numeric', month: 'short' }) {
  return parseISODate(iso).toLocaleDateString('es-CO', options);
}

export function formatLongDate(iso) {
  return capitalize(formatDate(iso, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }));
}

/** Matriz de semanas (lunes a domingo) para el mini calendario del mes que contiene `iso`. */
export function calendarMatrix(iso) {
  const { start, end } = monthRange(iso);
  const weeks = [];
  let cursor = startOfWeek(start);
  while (cursor <= end) {
    weeks.push(Array.from({ length: 7 }, (_, i) => addDays(cursor, i)));
    cursor = addDays(cursor, 7);
  }
  return weeks;
}

// ---------- Horas ----------
export const hourLabel = h => `${String(h).padStart(2, '0')}:00`;
export const hourOf = hhmm => Number(hhmm.slice(0, 2));
export const HOURS = Array.from({ length: 24 }, (_, h) => h);

// ---------- Dinero ----------
const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const money = value => currency.format(Number(value) || 0);
export const rate = value => `$${Number(value) % 1 ? Number(value).toFixed(2) : Number(value)}/h`;
export const percent = value => `${(Number(value || 0) * 100).toFixed(1)}%`;

// ---------- Selección de franjas en la grilla ----------
/**
 * Calcula la nueva selección al pulsar la celda (courtId, date, hour).
 * La selección es un rango contiguo [start, end) de horas en una misma cancha y fecha.
 */
export function nextSelection(selection, courtId, date, hour) {
  const single = { courtId, date, start: hour, end: hour + 1 };
  if (!selection || selection.courtId !== courtId || selection.date !== date) return single;
  const { start, end } = selection;
  if (hour === end) return { ...selection, end: end + 1 };
  if (hour === start - 1) return { ...selection, start: start - 1 };
  if (hour >= start && hour < end) {
    if (end - start === 1) return null;
    if (hour === start) return { ...selection, start: start + 1 };
    if (hour === end - 1) return { ...selection, end: end - 1 };
    return single;
  }
  return single;
}

/** Celda de la grilla: 'available' | 'booked' | 'mine' | 'past' | 'closed'. */
export function slotState(day, hour, myReservations, courtId) {
  const slot = day?.slots.find(s => hourOf(s.start_time) === hour);
  if (!slot) return 'closed';
  if (slot.status === 'booked') {
    const mine = myReservations.some(r => r.court_id === courtId && r.reservation_date === day.date && hourOf(r.start_time) <= hour && hour < hourOf(r.end_time));
    return mine ? 'mine' : 'booked';
  }
  return slot.status;
}

/** Horas (filas) que cubren la apertura más temprana y el cierre más tardío de los días dados. */
export function hourRows(days) {
  const hours = days.flatMap(d => d.slots.map(s => hourOf(s.start_time)));
  if (!hours.length) return [];
  const min = Math.min(...hours);
  const max = Math.max(...hours);
  return Array.from({ length: max - min + 1 }, (_, i) => min + i);
}

export function selectionIsBookable(selection, day) {
  if (!selection || !day) return false;
  for (let h = selection.start; h < selection.end; h += 1) {
    const slot = day.slots.find(s => hourOf(s.start_time) === h);
    if (!slot || slot.status !== 'available') return false;
  }
  return true;
}

export function sportIcon(sport = '') {
  const s = sport.toLowerCase();
  if (s.includes('pádel') || s.includes('padel')) return '🎾';
  if (s.includes('tenis')) return '🎾';
  if (s.includes('básquet') || s.includes('basquet') || s.includes('basket')) return '🏀';
  if (s.includes('vóley') || s.includes('voley') || s.includes('volley')) return '🏐';
  if (s.includes('fútbol') || s.includes('futbol')) return '⚽';
  return '🏟️';
}

export function initials(name = '') {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0].toUpperCase()).join('') || '?';
}
