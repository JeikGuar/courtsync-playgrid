import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../components/ui.jsx';
import AdminCourts, { rowsToSchedules, scheduleErrors, scheduleRows } from '../pages/AdminCourts.jsx';
import Dashboard from '../pages/Dashboard.jsx';
import Reservations from '../pages/Reservations.jsx';
import Schedule from '../pages/Schedule.jsx';
import { addDays, startOfWeek, today } from '../utils.js';
import { ADMIN, CLIENT, json, mockApi } from './mockApi.js';

const renderPage = ui => render(<ToastProvider>{ui}</ToastProvider>);

describe('Grilla semanal de horarios', () => {
  it('muestra bloques disponibles con tarifa, ocupados y permite reservar varias horas seguidas', async () => {
    const { calls } = mockApi();
    renderPage(<Schedule user={CLIENT} />);

    const tuesday = addDays(startOfWeek(today()), 1);
    const grid = await screen.findByRole('table');
    expect(within(grid).getAllByRole('button', { name: /: Disponible$/ }).length).toBeGreaterThan(0);
    expect(within(grid).getAllByText('$25/h').length).toBeGreaterThan(0);
    expect(within(grid).getByRole('button', { name: /09:00: Ocupado$/ })).toBeDisabled();

    const cell = hour => within(grid).getAllByRole('button', { name: new RegExp(`${hour}: `) })[1]; // columna del martes
    await userEvent.click(cell('08:00'));
    await userEvent.click(cell('09:00'));
    expect(cell('08:00')).toHaveAttribute('aria-pressed', 'true');
    expect(cell('09:00')).toHaveTextContent('Seleccionado');

    expect(screen.getByText('08:00 – 10:00')).toBeInTheDocument();
    expect(screen.getByText('$50.00')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Confirmar reserva' }));
    await waitFor(() => expect(calls.some(c => c.method === 'POST' && c.path === '/reservations')).toBe(true));
    expect(calls.find(c => c.method === 'POST' && c.path === '/reservations').body).toEqual({ court_id: 1, reservation_date: tuesday, start_time: '08:00', end_time: '10:00' });
    expect(await screen.findByText(/reserva confirmada/i)).toBeInTheDocument();
  });

  it('filtra canchas por deporte y cambia a la vista de día con todas las canchas', async () => {
    mockApi();
    renderPage(<Schedule user={CLIENT} />);
    await screen.findByRole('table');
    expect(screen.getByRole('tab', { name: /cancha central/i })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('checkbox', { name: /pádel/i }));
    expect(screen.queryByRole('tab', { name: /cancha central/i })).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /arena norte/i })).toHaveAttribute('aria-selected', 'true');

    await userEvent.click(screen.getByRole('checkbox', { name: /pádel/i }));
    await userEvent.click(screen.getByRole('tab', { name: /día por canchas/i }));
    const headers = within(await screen.findByRole('table')).getAllByRole('columnheader').map(h => h.textContent);
    expect(headers.some(h => h.includes('Cancha Central'))).toBe(true);
    expect(headers.some(h => h.includes('Arena Norte'))).toBe(true);
  });

  it('muestra el error 409 del backend cuando otra persona tomó la franja', async () => {
    mockApi({ overrides: { 'POST /reservations': () => json({ detail: 'La cancha ya está reservada en esa franja' }, 409) } });
    renderPage(<Schedule user={CLIENT} />);
    const grid = await screen.findByRole('table');
    await userEvent.click(within(grid).getAllByRole('button', { name: /10:00: Disponible/ })[1]);
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar reserva' }));
    expect(await screen.findByText('La cancha ya está reservada en esa franja')).toBeInTheDocument();
  });
});

describe('Reservas con filtros avanzados', () => {
  it('combina filtros de servidor (estado, fechas, cancha) y de cliente (deporte, tarifa)', async () => {
    const { calls } = mockApi({ user: ADMIN });
    renderPage(<Reservations user={ADMIN} navigate={() => {}} />);
    const table = await screen.findByRole('table');
    expect(within(table).getAllByRole('row')).toHaveLength(4); // cabecera + 3

    await userEvent.selectOptions(screen.getByLabelText('Deporte'), 'Pádel');
    expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(3);
    await userEvent.type(screen.getByLabelText('Tarifa mín. ($/h)'), '20');
    expect(screen.getByText('Ninguna reserva coincide con los filtros')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /limpiar/i }));
    await userEvent.selectOptions(screen.getByLabelText('Estado'), 'CANCELLED');
    await userEvent.selectOptions(screen.getByLabelText('Cancha'), '2');
    await waitFor(() => {
      const last = calls.filter(c => c.path === '/reservations').at(-1);
      expect(last.search.get('status')).toBe('CANCELLED');
      expect(last.search.get('court_id')).toBe('2');
    });
  });

  it('cancela una reserva tras confirmar en el diálogo', async () => {
    const { calls } = mockApi({ overrides: { 'PATCH /reservations/10/cancel': () => json({}) } });
    renderPage(<Reservations user={CLIENT} navigate={() => {}} />);
    await screen.findByRole('table');
    await userEvent.click(screen.getAllByRole('button', { name: /cancelar/i })[0]);
    const dialog = screen.getByRole('dialog', { name: 'Cancelar reserva' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Sí, cancelar' }));
    await waitFor(() => expect(calls.some(c => c.method === 'PATCH' && c.path === '/reservations/10/cancel')).toBe(true));
    expect(await screen.findByText('Reserva cancelada')).toBeInTheDocument();
  });
});

describe('Dashboard administrativo', () => {
  it('muestra KPIs, gráficas y exporta el CSV con los filtros activos', async () => {
    const { calls } = mockApi({ user: ADMIN });
    const createObjectURL = vi.fn(() => 'blob:csv');
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() }));
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    renderPage(<Dashboard />);
    expect(await screen.findByText('5.0%')).toBeInTheDocument();
    expect(screen.getByText('$68.00')).toBeInTheDocument();
    expect(screen.getByText('1 canceladas')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Reservas por día' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Reservas por día de la semana' })).toBeInTheDocument();

    await userEvent.selectOptions(screen.getByLabelText('Cancha'), '1');
    await userEvent.click(screen.getByRole('button', { name: /exportar csv/i }));
    await waitFor(() => expect(click).toHaveBeenCalled());
    const exportCall = calls.find(c => c.path === '/reports/reservations.csv');
    expect(exportCall.search.get('court_id')).toBe('1');
    expect(exportCall.search.get('start_date')).toBe(addDays(today(), -7));
    expect(exportCall.search.get('end_date')).toBe(addDays(today(), 30));
    expect(createObjectURL).toHaveBeenCalled();
    expect(await screen.findByText(/csv descargado: playgrid-reservas_2026-12-01_2026-12-31.csv/i)).toBeInTheDocument();
  });
});

describe('Gestión de canchas y horarios', () => {
  it('convierte horarios entre backend y editor y valida apertura < cierre', () => {
    const rows = scheduleRows([{ day_of_week: 0, open_time: '06:00', close_time: '22:00' }]);
    expect(rows).toHaveLength(7);
    expect(rows[0]).toMatchObject({ open: true, open_time: 6, close_time: 22 });
    expect(rows[1].open).toBe(false);
    expect(rowsToSchedules(rows)).toEqual([{ day_of_week: 0, open_time: '06:00', close_time: '22:00' }]);
    expect(scheduleErrors([{ ...rows[0], open_time: 22, close_time: 8 }])).toHaveLength(1);
  });

  it('crea una cancha con su horario semanal', async () => {
    const { calls } = mockApi({ user: ADMIN, overrides: { 'POST /courts': body => json({ id: 3, ...body, created_at: '', schedules: [] }, 201) } });
    renderPage(<AdminCourts />);
    await screen.findByText('Cancha Central');
    await userEvent.click(screen.getByRole('button', { name: /nueva cancha/i }));
    const dialog = screen.getByRole('dialog', { name: 'Nueva cancha' });
    await userEvent.type(within(dialog).getByLabelText('Nombre'), 'Cancha Vóley');
    await userEvent.type(within(dialog).getByLabelText('Deporte'), 'Vóley');
    await userEvent.type(within(dialog).getByLabelText('Tarifa por hora ($)'), '15');
    await userEvent.click(within(dialog).getByRole('checkbox', { name: 'Domingo' }));
    await userEvent.selectOptions(within(dialog).getByLabelText('Cierre Lunes'), '18');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Guardar' }));

    await waitFor(() => expect(calls.some(c => c.method === 'POST' && c.path === '/courts')).toBe(true));
    const body = calls.find(c => c.method === 'POST' && c.path === '/courts').body;
    expect(body).toMatchObject({ name: 'Cancha Vóley', sport_type: 'Vóley', hourly_rate: 15, is_active: true });
    expect(body.schedules).toHaveLength(6);
    expect(body.schedules[0]).toEqual({ day_of_week: 0, open_time: '06:00', close_time: '18:00' });
    expect(body.schedules.some(s => s.day_of_week === 6)).toBe(false);
  });
});
