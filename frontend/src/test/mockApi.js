import { vi } from 'vitest';
import { addDays, startOfWeek, today } from '../utils.js';

export const CLIENT = { id: 2, email: 'demo@playgrid.com', full_name: 'Cliente demo', role: 'cliente', is_active: true, created_at: '2026-11-01T10:00:00' };
export const ADMIN = { id: 1, email: 'admin@playgrid.com', full_name: 'Administrador', role: 'administrador', is_active: true, created_at: '2026-11-01T10:00:00' };

const schedules = Array.from({ length: 7 }, (_, d) => ({ id: d + 1, day_of_week: d, open_time: '08:00', close_time: '12:00' }));
export const COURTS = [
  { id: 1, name: 'Cancha Central', sport_type: 'Fútbol 5', description: 'Sintética', hourly_rate: 25, is_active: true, created_at: '2026-11-01T10:00:00', schedules },
  { id: 2, name: 'Arena Norte', sport_type: 'Pádel', description: 'Panorámica', hourly_rate: 18, is_active: true, created_at: '2026-11-01T10:00:00', schedules },
];

/** Disponibilidad de una semana futura: 08–12 cada día; 09:00 ocupado el primer día. */
export function availabilityFor(courtId, start) {
  return {
    court_id: courtId,
    court_name: COURTS.find(c => c.id === courtId).name,
    hourly_rate: COURTS.find(c => c.id === courtId).hourly_rate,
    days: Array.from({ length: 7 }, (_, i) => {
      const date = addDays(start, i);
      return {
        date,
        day_of_week: i,
        open_time: '08:00',
        close_time: '12:00',
        slots: [8, 9, 10, 11].map(h => ({
          start_time: `${String(h).padStart(2, '0')}:00`,
          end_time: `${String(h + 1).padStart(2, '0')}:00`,
          status: i === 0 && h === 9 ? 'booked' : 'available',
        })),
      };
    }),
  };
}

export const RESERVATIONS = [
  { id: 10, user_id: 2, court_id: 1, court_name: 'Cancha Central', user_name: 'Cliente demo', reservation_date: addDays(today(), 3), start_time: '10:00', end_time: '12:00', hourly_rate_snapshot: 25, total_amount: 50, status: 'CONFIRMED', created_at: '2026-11-29T10:00:00', cancelled_at: null },
  { id: 11, user_id: 2, court_id: 2, court_name: 'Arena Norte', user_name: 'Cliente demo', reservation_date: addDays(today(), 5), start_time: '08:00', end_time: '09:00', hourly_rate_snapshot: 18, total_amount: 18, status: 'CANCELLED', created_at: '2026-11-28T10:00:00', cancelled_at: '2026-11-29T10:00:00' },
  { id: 12, user_id: 3, court_id: 2, court_name: 'Arena Norte', user_name: 'Otra Persona', reservation_date: addDays(today(), 6), start_time: '11:00', end_time: '12:00', hourly_rate_snapshot: 18, total_amount: 18, status: 'CONFIRMED', created_at: '2026-11-30T09:00:00', cancelled_at: null },
];

export const SUMMARY = {
  filters: {},
  total_reservations: 2,
  cancelled_reservations: 1,
  usage_hours: 3,
  available_hours: 60,
  occupancy_rate: 0.05,
  total_revenue: 68,
  courts: [
    { court_id: 1, court: 'Cancha Central', sport_type: 'Fútbol 5', reservations: 1, hours: 2, revenue: 50, occupancy_rate: 0.0667 },
    { court_id: 2, court: 'Arena Norte', sport_type: 'Pádel', reservations: 1, hours: 1, revenue: 18, occupancy_rate: 0.0333 },
  ],
  by_day: [{ date: '2026-12-01', reservations: 2, hours: 3, revenue: 68 }, { date: '2026-12-02', reservations: 0, hours: 0, revenue: 0 }],
  by_weekday: ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map((label, i) => ({ day_of_week: i, label, reservations: i === 0 ? 2 : 0, hours: i === 0 ? 3 : 0, revenue: i === 0 ? 68 : 0 })),
};

function json(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });
}

/**
 * Sustituye fetch por un enrutador simple. `overrides` permite responder rutas concretas:
 *   { 'POST /reservations': (body, url) => json(...) }
 */
export function mockApi({ user = CLIENT, overrides = {} } = {}) {
  const calls = [];
  const fetchMock = vi.fn(async (input, init = {}) => {
    const url = new URL(String(input));
    const path = url.pathname.replace(/^\/api/, '');
    const method = (init.method || 'GET').toUpperCase();
    const body = init.body && typeof init.body === 'string' ? JSON.parse(init.body) : init.body;
    calls.push({ method, path, search: url.searchParams, body, headers: init.headers || {} });
    const key = `${method} ${path}`;
    if (overrides[key]) return overrides[key](body, url);

    if (key === 'GET /health') return json({ status: 'ok', database: 'postgresql' });
    if (key === 'POST /auth/login') {
      const params = new URLSearchParams(body);
      if (params.get('password') === 'mala') return json({ detail: 'Correo o contraseña incorrectos' }, 401);
      const u = params.get('username') === ADMIN.email ? ADMIN : CLIENT;
      return json({ access_token: `token-${u.id}`, token_type: 'bearer', user: u });
    }
    if (key === 'GET /auth/me') return json(user);
    if (key === 'GET /courts') return json(COURTS);
    if (key === 'GET /courts/sports') return json(['Fútbol 5', 'Pádel']);
    const availability = /^\/courts\/(\d+)\/availability$/.exec(path);
    if (method === 'GET' && availability) {
      return json(availabilityFor(Number(availability[1]), url.searchParams.get('start_date') || startOfWeek(today())));
    }
    if (key === 'GET /reservations') return json(user.role === 'administrador' ? RESERVATIONS : RESERVATIONS.filter(r => r.user_id === user.id));
    if (key === 'POST /reservations') {
      const court = COURTS.find(c => c.id === body.court_id);
      const hours = Number(body.end_time.slice(0, 2)) - Number(body.start_time.slice(0, 2));
      return json({ id: 99, user_id: user.id, court_name: court.name, user_name: user.full_name, hourly_rate_snapshot: court.hourly_rate, total_amount: hours * court.hourly_rate, status: 'CONFIRMED', created_at: '2026-11-30T10:00:00', cancelled_at: null, ...body }, 201);
    }
    if (key === 'GET /reports/summary') return json(SUMMARY);
    if (key === 'GET /reports/reservations.csv') {
      return new Response('﻿id,fecha\n1,2026-12-01\n', { status: 200, headers: { 'Content-Type': 'text/csv', 'Content-Disposition': 'attachment; filename="playgrid-reservas_2026-12-01_2026-12-31.csv"' } });
    }
    if (key === 'GET /users') return json([ADMIN, CLIENT]);
    return json({ detail: `Ruta no simulada: ${key}` }, 404);
  });
  vi.stubGlobal('fetch', fetchMock);
  return { fetchMock, calls };
}

export { json };
