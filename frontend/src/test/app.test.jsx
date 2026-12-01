import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import App from '../App.jsx';
import { ADMIN, CLIENT, mockApi } from './mockApi.js';

describe('Login y portal', () => {
  it('muestra el login con acceso rápido a las cuentas demo y el estado de la plataforma', async () => {
    mockApi();
    render(<App />);
    expect(screen.getByRole('heading', { name: /bienvenido de nuevo/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /cliente demo/i })).toHaveTextContent('demo@playgrid.com');
    expect(screen.getByRole('button', { name: /administrador demo/i })).toHaveTextContent('admin@playgrid.com');
    expect(await screen.findByText('Operativa')).toBeInTheDocument();
  });

  it('el acceso rápido de cliente entra al portal con la grilla de horarios', async () => {
    const { calls } = mockApi();
    render(<App />);
    await userEvent.click(screen.getByRole('button', { name: /cliente demo/i }));

    const nav = await screen.findByRole('navigation', { name: 'Principal' });
    expect(within(nav).getByRole('button', { name: /horarios/i })).toHaveAttribute('aria-current', 'page');
    expect(within(nav).getByRole('button', { name: /mis reservas/i })).toBeInTheDocument();
    expect(within(nav).queryByRole('button', { name: /dashboard/i })).not.toBeInTheDocument();
    expect(within(nav).queryByRole('button', { name: /canchas/i })).not.toBeInTheDocument();

    const login = calls.find(c => c.path === '/auth/login');
    expect(login.body.get('username')).toBe(CLIENT.email);
    expect(localStorage.getItem('playgrid_token')).toBe('token-2');
  });

  it('el administrador ve dashboard, canchas y usuarios', async () => {
    mockApi({ user: ADMIN });
    render(<App />);
    await userEvent.click(screen.getByRole('button', { name: /administrador demo/i }));
    const nav = await screen.findByRole('navigation', { name: 'Principal' });
    for (const label of [/dashboard/i, /horarios/i, /reservas/i, /canchas/i, /usuarios/i]) {
      expect(within(nav).getByRole('button', { name: label })).toBeInTheDocument();
    }
    expect(await screen.findByRole('heading', { name: /dashboard de utilización/i })).toBeInTheDocument();
  });

  it('muestra el error del backend con credenciales incorrectas', async () => {
    mockApi();
    render(<App />);
    await userEvent.type(screen.getByLabelText(/correo electrónico/i), 'demo@playgrid.com');
    await userEvent.type(screen.getByLabelText(/contraseña/i), 'mala');
    await userEvent.click(screen.getByRole('button', { name: 'Iniciar sesión' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Correo o contraseña incorrectos');
  });

  it('registra clientes con full_name', async () => {
    const { calls } = mockApi({ overrides: {
      'POST /auth/register': body => new Response(JSON.stringify({ access_token: 't', token_type: 'bearer', user: { ...CLIENT, full_name: body.full_name } }), { status: 201 }),
    } });
    render(<App />);
    await userEvent.click(screen.getByRole('button', { name: 'Regístrate' }));
    await userEvent.type(screen.getByLabelText(/nombre completo/i), 'Ana Pérez');
    await userEvent.type(screen.getByLabelText(/correo electrónico/i), 'ana@example.com');
    await userEvent.type(screen.getByLabelText(/contraseña/i), 'Segura123!');
    await userEvent.click(screen.getByRole('button', { name: 'Crear cuenta' }));
    await waitFor(() => expect(calls.some(c => c.path === '/auth/register')).toBe(true));
    expect(calls.find(c => c.path === '/auth/register').body).toEqual({ full_name: 'Ana Pérez', email: 'ana@example.com', password: 'Segura123!' });
    expect(await screen.findByText('Ana Pérez')).toBeInTheDocument();
  });

  it('restaura la sesión con el token guardado y permite cerrarla', async () => {
    localStorage.setItem('playgrid_token', 'token-2');
    mockApi();
    render(<App />);
    expect(await screen.findByText('Cliente demo')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /cerrar sesión/i }));
    expect(screen.getByRole('heading', { name: /bienvenido de nuevo/i })).toBeInTheDocument();
    expect(localStorage.getItem('playgrid_token')).toBeNull();
  });
});
