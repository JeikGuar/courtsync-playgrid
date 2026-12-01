// Cliente HTTP de la API PlayGrid (FastAPI). Token JWT en localStorage ("recordarme") o sessionStorage.
export const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:8000/api').replace(/\/$/, '');
const TOKEN_KEY = 'playgrid_token';

function storageGet(storage) {
  try { return storage.getItem(TOKEN_KEY); } catch { return null; }
}

export function getToken() {
  return storageGet(localStorage) || storageGet(sessionStorage);
}

export function setToken(token, remember = true) {
  clearToken();
  try { (remember ? localStorage : sessionStorage).setItem(TOKEN_KEY, token); } catch { /* almacenamiento bloqueado */ }
}

export function clearToken() {
  try { localStorage.removeItem(TOKEN_KEY); sessionStorage.removeItem(TOKEN_KEY); } catch { /* ignore */ }
}

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

function errorMessage(data, status) {
  const detail = data?.detail;
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail) && detail.length) {
    // Errores de validación de FastAPI/Pydantic
    return detail.map(d => String(d.msg || '').replace(/^Value error, /, '')).filter(Boolean).join('. ');
  }
  if (status === 0) return 'No se pudo conectar con el servidor';
  return 'No se pudo completar la solicitud';
}

let onUnauthorized = () => {};
export function setUnauthorizedHandler(handler) {
  onUnauthorized = handler;
}

async function raw(path, { method = 'GET', body, form, headers = {} } = {}) {
  const token = getToken();
  const init = { method, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers } };
  if (form) {
    init.body = new URLSearchParams(form);
    init.headers['Content-Type'] = 'application/x-www-form-urlencoded';
  } else if (body !== undefined) {
    init.body = JSON.stringify(body);
    init.headers['Content-Type'] = 'application/json';
  }
  let res;
  try {
    res = await fetch(`${API_URL}${path}`, init);
  } catch {
    throw new ApiError(errorMessage(null, 0), 0);
  }
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    if (res.status === 401 && token && !path.startsWith('/auth/login')) onUnauthorized();
    throw new ApiError(errorMessage(data, res.status), res.status);
  }
  return res;
}

export async function request(path, options) {
  const res = await raw(path, options);
  if (res.status === 204) return null;
  return res.json();
}

export function query(params) {
  const entries = Object.entries(params || {}).filter(([, v]) => v !== '' && v !== null && v !== undefined);
  return entries.length ? `?${new URLSearchParams(entries)}` : '';
}

export const api = {
  health: () => request('/health'),
  login: (email, password) => request('/auth/login', { method: 'POST', form: { username: email, password } }),
  register: payload => request('/auth/register', { method: 'POST', body: payload }),
  me: () => request('/auth/me'),

  courts: (params = {}) => request(`/courts${query(params)}`),
  sports: () => request('/courts/sports'),
  createCourt: payload => request('/courts', { method: 'POST', body: payload }),
  updateCourt: (id, payload) => request(`/courts/${id}`, { method: 'PUT', body: payload }),
  deactivateCourt: id => request(`/courts/${id}`, { method: 'DELETE' }),
  replaceSchedules: (id, schedules) => request(`/courts/${id}/schedules`, { method: 'PUT', body: { schedules } }),
  availability: (courtId, startDate, days = 7) => request(`/courts/${courtId}/availability${query({ start_date: startDate, days })}`),

  reservations: (params = {}) => request(`/reservations${query(params)}`),
  createReservation: payload => request('/reservations', { method: 'POST', body: payload }),
  updateReservation: (id, payload) => request(`/reservations/${id}`, { method: 'PUT', body: payload }),
  cancelReservation: id => request(`/reservations/${id}/cancel`, { method: 'PATCH' }),

  reportSummary: (params = {}) => request(`/reports/summary${query(params)}`),
  users: () => request('/users'),
  updateUser: (id, payload) => request(`/users/${id}`, { method: 'PATCH', body: payload }),

  async downloadReservationsCsv(params = {}) {
    const res = await raw(`/reports/reservations.csv${query(params)}`);
    const disposition = res.headers.get('Content-Disposition') || '';
    const filename = /filename="?([^"]+)"?/.exec(disposition)?.[1] || 'playgrid-reservas.csv';
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return filename;
  },
};
