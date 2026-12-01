import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, clearToken, getToken, setUnauthorizedHandler } from './api.js';
import { Icon, Loading, Logo, ToastProvider, useToast } from './components/ui.jsx';
import AdminCourts from './pages/AdminCourts.jsx';
import AdminUsers from './pages/AdminUsers.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Login from './pages/Login.jsx';
import Reservations from './pages/Reservations.jsx';
import Schedule from './pages/Schedule.jsx';
import { ROLE_ADMIN, initials } from './utils.js';

const VIEWS = {
  dashboard: { label: 'Dashboard', icon: 'chart', admin: true, component: Dashboard },
  horarios: { label: 'Horarios', icon: 'calendar', component: Schedule },
  reservas: { label: 'Reservas', clientLabel: 'Mis reservas', icon: 'list', component: Reservations },
  canchas: { label: 'Canchas', icon: 'court', admin: true, component: AdminCourts },
  usuarios: { label: 'Usuarios', icon: 'users', admin: true, component: AdminUsers },
};

function viewsFor(user) {
  return Object.entries(VIEWS).filter(([, v]) => !v.admin || user.role === ROLE_ADMIN);
}

function currentHash() {
  return window.location.hash.replace(/^#\/?/, '');
}

function Shell({ user, onLogout }) {
  const available = useMemo(() => viewsFor(user), [user]);
  const fallback = user.role === ROLE_ADMIN ? 'dashboard' : 'horarios';
  const [view, setView] = useState(() => (available.some(([k]) => k === currentHash()) ? currentHash() : fallback));

  useEffect(() => {
    const onHash = () => {
      const next = currentHash();
      if (available.some(([k]) => k === next)) setView(next);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [available]);

  const go = key => {
    setView(key);
    if (currentHash() !== key) window.history.replaceState(null, '', `#/${key}`);
    window.scrollTo?.({ top: 0 });
  };

  const Page = VIEWS[view].component;
  return (
    <div className="shell">
      <header className="topbar">
        <div className="topbar-inner">
          <button type="button" className="brand-btn" onClick={() => go(fallback)} aria-label="Ir al inicio"><Logo size={32} /></button>
          <nav className="main-nav" aria-label="Principal">
            {available.map(([key, v]) => (
              <button key={key} type="button" className={`nav-link ${view === key ? 'active' : ''}`} aria-current={view === key ? 'page' : undefined} onClick={() => go(key)}>
                <Icon name={v.icon} size={16} />
                <span>{user.role === ROLE_ADMIN ? v.label : v.clientLabel || v.label}</span>
              </button>
            ))}
          </nav>
          <div className="topbar-actions">
            {view !== 'horarios' && <button type="button" className="btn btn-dark btn-sm hide-mobile" onClick={() => go('horarios')}>Reservar ahora</button>}
            <div className="user-chip" title={`${user.full_name} · ${user.email}`}>
              <span className="avatar">{initials(user.full_name)}</span>
              <span className="user-meta hide-mobile">
                <strong>{user.full_name}</strong>
                <small>{user.role === ROLE_ADMIN ? 'Administrador' : 'Cliente'}</small>
              </span>
            </div>
            <button type="button" className="icon-btn" onClick={onLogout} aria-label="Cerrar sesión" title="Cerrar sesión"><Icon name="logout" /></button>
          </div>
        </div>
      </header>
      <main className="page">
        <Page user={user} navigate={go} />
      </main>
    </div>
  );
}

function Root() {
  const { notify } = useToast();
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(() => Boolean(getToken()));

  const logout = useCallback((message) => {
    clearToken();
    setUser(null);
    window.history.replaceState(null, '', window.location.pathname);
    if (message) notify(message, 'error');
  }, [notify]);

  useEffect(() => {
    setUnauthorizedHandler(() => logout('Tu sesión expiró. Vuelve a iniciar sesión.'));
    if (!getToken()) return;
    api.me().then(setUser).catch(() => clearToken()).finally(() => setChecking(false));
  }, [logout]);

  if (checking) return <div className="center-screen"><Loading label="Restaurando sesión…" /></div>;
  if (!user) return <Login onLogin={setUser} />;
  return <Shell user={user} onLogout={() => logout()} />;
}

export default function App() {
  return (
    <ToastProvider>
      <Root />
    </ToastProvider>
  );
}
