import { describe, expect, it } from 'vitest';
import { query } from '../api.js';
import { niceTicks } from '../components/ui.jsx';
import { addDays, calendarMatrix, hourRows, money, nextSelection, rate, selectionIsBookable, slotState, startOfWeek, weekdayIndex } from '../utils.js';

describe('fechas', () => {
  it('usa 0 = lunes como el backend', () => {
    expect(weekdayIndex('2026-11-30')).toBe(0); // lunes
    expect(weekdayIndex('2026-12-06')).toBe(6); // domingo
  });

  it('calcula el lunes de la semana y suma días cruzando meses', () => {
    expect(startOfWeek('2026-12-03')).toBe('2026-11-30');
    expect(startOfWeek('2026-11-30')).toBe('2026-11-30');
    expect(addDays('2026-11-30', 2)).toBe('2026-12-02');
  });

  it('arma el calendario del mes en semanas de lunes a domingo', () => {
    const weeks = calendarMatrix('2026-12-15');
    expect(weeks[0][0]).toBe('2026-11-30');
    expect(weeks.every(w => w.length === 7)).toBe(true);
    expect(weeks.flat()).toContain('2026-12-31');
  });
});

describe('selección de franjas', () => {
  it('extiende hacia ambos lados, reduce por los bordes y reinicia al cambiar de celda', () => {
    let sel = nextSelection(null, 1, '2026-12-01', 10);
    expect(sel).toEqual({ courtId: 1, date: '2026-12-01', start: 10, end: 11 });
    sel = nextSelection(sel, 1, '2026-12-01', 11);
    sel = nextSelection(sel, 1, '2026-12-01', 9);
    expect(sel).toMatchObject({ start: 9, end: 12 });
    expect(nextSelection(sel, 1, '2026-12-01', 9)).toMatchObject({ start: 10, end: 12 });
    expect(nextSelection(sel, 1, '2026-12-01', 11)).toMatchObject({ start: 9, end: 11 });
    expect(nextSelection(sel, 1, '2026-12-01', 10)).toMatchObject({ start: 10, end: 11 });
    expect(nextSelection(sel, 1, '2026-12-01', 15)).toMatchObject({ start: 15, end: 16 });
    expect(nextSelection(sel, 2, '2026-12-01', 10)).toMatchObject({ courtId: 2, start: 10, end: 11 });
    expect(nextSelection({ courtId: 1, date: '2026-12-01', start: 10, end: 11 }, 1, '2026-12-01', 10)).toBeNull();
  });

  const day = { date: '2026-12-01', slots: [
    { start_time: '08:00', status: 'available' },
    { start_time: '09:00', status: 'booked' },
    { start_time: '10:00', status: 'past' },
  ] };

  it('clasifica celdas: disponible, ocupada, mía, pasada y cerrada', () => {
    const mine = [{ court_id: 1, reservation_date: '2026-12-01', start_time: '09:00', end_time: '10:00' }];
    expect(slotState(day, 8, [], 1)).toBe('available');
    expect(slotState(day, 9, [], 1)).toBe('booked');
    expect(slotState(day, 9, mine, 1)).toBe('mine');
    expect(slotState(day, 10, [], 1)).toBe('past');
    expect(slotState(day, 20, [], 1)).toBe('closed');
  });

  it('solo permite reservar si todas las horas están libres', () => {
    expect(selectionIsBookable({ start: 8, end: 9 }, day)).toBe(true);
    expect(selectionIsBookable({ start: 8, end: 10 }, day)).toBe(false);
  });

  it('calcula las filas de horas de varios días', () => {
    expect(hourRows([{ slots: [{ start_time: '09:00' }] }, { slots: [{ start_time: '07:00' }, { start_time: '11:00' }] }])).toEqual([7, 8, 9, 10, 11]);
    expect(hourRows([])).toEqual([]);
  });
});

describe('ejes de gráficas', () => {
  it('usa marcas enteras sin repetir para conteos pequeños y redondas para importes', () => {
    expect(niceTicks(0, true)).toEqual([0, 1, 2, 3, 4]);
    expect(niceTicks(2, true)).toEqual([0, 1, 2, 3, 4]);
    expect(niceTicks(9, true)).toEqual([0, 5, 10, 15, 20]);
    expect(niceTicks(68)).toEqual([0, 20, 40, 60, 80]);
  });
});

describe('formato y query string', () => {
  it('formatea importes y tarifas', () => {
    expect(money(68)).toBe('$68.00');
    expect(rate(25)).toBe('$25/h');
    expect(rate(12.5)).toBe('$12.50/h');
  });

  it('omite parámetros vacíos', () => {
    expect(query({ status: 'CONFIRMED', court_id: '', start_date: null, days: 7 })).toBe('?status=CONFIRMED&days=7');
    expect(query({})).toBe('');
  });
});
