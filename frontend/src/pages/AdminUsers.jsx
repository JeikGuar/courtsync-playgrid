import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import { Loading, useToast } from '../components/ui.jsx';
import { ROLE_ADMIN, formatDate, initials } from '../utils.js';

export default function AdminUsers({ user: me }) {
  const { notify } = useToast();
  const [users, setUsers] = useState(null);
  const [search, setSearch] = useState('');

  const load = useCallback(() => {
    api.users().then(setUsers).catch(err => { setUsers([]); notify(err.message, 'error'); });
  }, [notify]);
  useEffect(() => { load(); }, [load]);

  const update = async (u, patch, message) => {
    try {
      await api.updateUser(u.id, patch);
      notify(message);
      load();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const term = search.trim().toLowerCase();
  const visible = (users || []).filter(u => !term || `${u.full_name} ${u.email}`.toLowerCase().includes(term));

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1>Usuarios</h1>
          <p className="muted">Gestiona roles y acceso. El registro público siempre crea cuentas de cliente.</p>
        </div>
        <input type="search" className="search-input" placeholder="Buscar por nombre o correo…" value={search} onChange={e => setSearch(e.target.value)} aria-label="Buscar usuarios" />
      </div>
      {!users ? <Loading /> : (
        <div className="table-card">
          <table className="data-table">
            <thead><tr><th>Usuario</th><th>Rol</th><th>Alta</th><th>Estado</th></tr></thead>
            <tbody>
              {visible.map(u => {
                const self = u.id === me.id;
                return (
                  <tr key={u.id}>
                    <td data-label="Usuario">
                      <div className="user-cell">
                        <span className="avatar avatar-sm">{initials(u.full_name)}</span>
                        <span><strong>{u.full_name}{self && ' (tú)'}</strong><small className="cell-sub">{u.email}</small></span>
                      </div>
                    </td>
                    <td data-label="Rol">
                      <select value={u.role} disabled={self} aria-label={`Rol de ${u.full_name}`} onChange={e => update(u, { role: e.target.value }, `Rol de ${u.full_name} actualizado`)}>
                        <option value="cliente">Cliente</option>
                        <option value={ROLE_ADMIN}>Administrador</option>
                      </select>
                    </td>
                    <td data-label="Alta">{formatDate(u.created_at.slice(0, 10), { day: 'numeric', month: 'short', year: 'numeric' })}</td>
                    <td data-label="Estado">
                      <label className="switch">
                        <input type="checkbox" checked={u.is_active} disabled={self} onChange={e => update(u, { is_active: e.target.checked }, `${u.full_name} ${e.target.checked ? 'activado' : 'desactivado'}`)} />
                        <span className="switch-track" aria-hidden="true" />
                        <span className="switch-label">{u.is_active ? 'Activo' : 'Inactivo'}</span>
                      </label>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
