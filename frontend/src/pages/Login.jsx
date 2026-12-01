import { useEffect, useState } from 'react';
import { api, setToken } from '../api.js';
import { Icon, Logo } from '../components/ui.jsx';

export const DEMO_ACCOUNTS = [
  { label: 'Cliente demo', email: 'demo@playgrid.com', password: 'Demo123!', hint: 'Reserva canchas y gestiona tus reservas' },
  { label: 'Administrador demo', email: 'admin@playgrid.com', password: 'Admin123!', hint: 'Dashboard, canchas, horarios y reportes' },
];

function PlatformStatus() {
  const [status, setStatus] = useState('checking');
  useEffect(() => {
    let alive = true;
    api.health().then(() => alive && setStatus('ok')).catch(() => alive && setStatus('down'));
    return () => { alive = false; };
  }, []);
  const label = { checking: 'Comprobando…', ok: 'Operativa', down: 'Sin conexión con la API' }[status];
  return (
    <div className={`platform-status status-${status}`}>
      <span className="dot" aria-hidden="true" /> Estado de la plataforma: <strong>{label}</strong>
    </div>
  );
}

export default function Login({ onLogin }) {
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ full_name: '', email: '', password: '' });
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const isRegister = mode === 'register';

  const authenticate = async (action) => {
    setError('');
    setBusy(true);
    try {
      const data = await action();
      setToken(data.access_token, remember);
      onLogin(data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const submit = e => {
    e.preventDefault();
    authenticate(() => (isRegister ? api.register(form) : api.login(form.email, form.password)));
  };

  const quickLogin = account => {
    setMode('login');
    setForm(f => ({ ...f, email: account.email, password: account.password }));
    authenticate(() => api.login(account.email, account.password));
  };

  const set = field => e => setForm({ ...form, [field]: e.target.value });

  return (
    <div className="login-page">
      <div className="login-grid-bg" aria-hidden="true" />
      <header className="login-top">
        <Logo size={36} subtitle={isRegister ? 'Crear cuenta' : 'Iniciar sesión'} />
      </header>

      <div className="login-frame">
        <aside className="login-brand">
          <img src="/assets/logo_animado.gif" alt="CourtSync Labs" className="login-brand-logo" />
          <div>
            <h2>PlayGrid</h2>
            <p>Portal de usuarios</p>
          </div>
        </aside>

        <section className="login-card" aria-labelledby="login-title">
          <h1 id="login-title">{isRegister ? <>Crea tu cuenta<br />en PlayGrid</> : <>Bienvenido de nuevo<br />Accede a tu portal</>}</h1>
          <p className="muted">{isRegister ? 'Regístrate como cliente para reservar canchas en segundos.' : 'Inicia sesión en tu cuenta PlayGrid para gestionar tus reservas.'}</p>

          <form onSubmit={submit} className="form-stack">
            {isRegister && (
              <label className="field">
                <span>Nombre completo</span>
                <input value={form.full_name} onChange={set('full_name')} placeholder="Nombre y apellido" minLength={2} maxLength={120} required autoComplete="name" />
              </label>
            )}
            <label className="field">
              <span>Correo electrónico</span>
              <input type="email" value={form.email} onChange={set('email')} placeholder="tu@correo.com" required autoComplete="email" />
            </label>
            <label className="field">
              <span>Contraseña</span>
              <input type="password" value={form.password} onChange={set('password')} placeholder={isRegister ? 'Mínimo 8 caracteres' : 'Contraseña'} minLength={isRegister ? 8 : undefined} required autoComplete={isRegister ? 'new-password' : 'current-password'} />
            </label>
            {!isRegister && (
              <label className="checkbox">
                <input type="checkbox" checked={remember} onChange={e => setRemember(e.target.checked)} />
                <span>Recordarme en este equipo</span>
              </label>
            )}
            {error && <div className="alert alert-error" role="alert">{error}</div>}
            <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
              {busy ? 'Validando…' : isRegister ? 'Crear cuenta' : 'Iniciar sesión'}
            </button>
          </form>

          {!isRegister && (
            <>
              <div className="divider"><span>acceso rápido demo</span></div>
              <div className="demo-accounts">
                {DEMO_ACCOUNTS.map(account => (
                  <button key={account.email} type="button" className="demo-btn" onClick={() => quickLogin(account)} disabled={busy}>
                    <span className="demo-icon"><Icon name={account.email.startsWith('admin') ? 'chart' : 'calendar'} size={16} /></span>
                    <span className="demo-text">
                      <strong>{account.label}</strong>
                      <small>{account.email}</small>
                    </span>
                  </button>
                ))}
              </div>
            </>
          )}

          <p className="switch-mode">
            {isRegister ? '¿Ya tienes una cuenta? ' : '¿No tienes una cuenta? '}
            <button type="button" className="link" onClick={() => { setMode(isRegister ? 'login' : 'register'); setError(''); }}>
              {isRegister ? 'Inicia sesión' : 'Regístrate'}
            </button>
          </p>
        </section>

        <PlatformStatus />
      </div>
      <footer className="login-footer">© {new Date().getFullYear()} CourtSync Labs LLC · PlayGrid</footer>
    </div>
  );
}
