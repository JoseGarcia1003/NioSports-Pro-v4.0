import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, cleanup, waitFor, fireEvent } from '@testing-library/svelte';
vi.mock('$lib/services/authenticated-fetch.js', () => ({ authenticatedFetch: (url, options) => fetch(url, options) }));
import BetSheet from '../../src/lib/components/BetSheet.svelte';
import MyBets from '../../src/lib/components/MyBets.svelte';
import { authStore } from '../../src/lib/stores/auth.js';

const game = { gameId: 9, day: '2026-12-25', home: 'BOS', visitor: 'MIA', tipoff: '2099-12-26T00:00:00Z' };
const player = { ...game, market: 'player', source: 'signal', playerId: 7, name: 'Jayson Tatum', team: 'BOS', stat: 'pts', side: 'over', line: 25.5 };
const bank = (over = {}) => ({ wallet: { available_minor: 10000, reserved_minor: 0 }, tickets: [], history: [], entries: [], live: {}, ...over });
let calls;
const serve = (...bodies) => vi.stubGlobal('fetch', vi.fn(async (url, init = {}) => { calls.push([init.method || 'GET', init.body && JSON.parse(init.body)]); const b = bodies.length > 1 ? bodies.shift() : bodies[0]; return new Response(JSON.stringify(b.body ?? b), { status: b.status ?? 200 }); }));
beforeEach(() => { calls = []; authStore.setUser({ uid: 'u' }); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const button = (screen, name) => screen.getAllByRole('button', { name, hidden: true }).at(-1);

describe('saving a bet', () => {
  it('records the stake, the price and the line of the member’s own book', async () => {
    serve(bank(), bank({ wallet: { available_minor: 7500, reserved_minor: 2500 } }));
    const onSaved = vi.fn(), screen = render(BetSheet, { draft: player, onSaved });
    await waitFor(() => expect(document.body.textContent).toContain('Disponible: $100,00'));
    expect(button(screen, 'Guardar apuesta').disabled).toBe(true);
    await fireEvent.input(screen.getByLabelText('Línea de tu casa'), { target: { value: '26,5' } });
    await fireEvent.input(screen.getByLabelText('Importe en dólares'), { target: { value: '25' } });
    await fireEvent.input(screen.getByLabelText('Cuota decimal'), { target: { value: '1,95' } });
    expect(document.body.textContent).toContain('+$23,75');
    await fireEvent.click(button(screen, 'Guardar apuesta'));
    await waitFor(() => expect(document.body.textContent).toContain('Te quedan $75,00 disponibles'));
    expect(calls[1]).toEqual(['POST', { type: 'stake', amountMinor: 2500, odds: 1.95, pick: { market: 'player', gameId: 9, day: '2026-12-25', source: 'signal', playerId: 7, stat: 'pts', team: 'BOS', side: 'over', line: 26.5 } }]);
    expect(onSaved).toHaveBeenCalledOnce();
  });
  it('shows why the server refused it and keeps what was typed', async () => {
    serve(bank(), { status: 403, body: { error: 'El importe supera tu límite por ticket.' } });
    const screen = render(BetSheet, { draft: player });
    await waitFor(() => expect(document.body.textContent).toContain('Disponible'));
    await fireEvent.input(screen.getByLabelText('Importe en dólares'), { target: { value: '25' } });
    await fireEvent.input(screen.getByLabelText('Cuota decimal'), { target: { value: '2' } });
    await fireEvent.click(button(screen, 'Guardar apuesta'));
    await waitFor(() => expect(screen.getByRole('alert', { hidden: true }).textContent).toContain('supera tu límite'));
    expect(screen.getByLabelText('Importe en dólares').value).toBe('25');
  });
  it('sends a member without capital to add it', async () => {
    serve({ wallet: null, tickets: [], history: [] });
    render(BetSheet, { draft: player });
    await waitFor(() => expect(document.body.textContent).toContain('No tienes saldo disponible'));
  });
});

describe('my bets', () => {
  const t = (id, status, pick, over = {}) => ({ id, status, stake_minor: 1000, odds: 1.9, note: '', created_at: '2026-12-25T12:00:00Z', settled_at: '2026-12-26T06:00:00Z', settled_by: 'auto', pick, ...over });
  const total = { ...game, market: 'total', period: 'game', side: 'over', line: 210.5, source: 'board' };
  const data = bank({ tickets: [t('p', 'pending', total)], live: { p: { game: { status_state: 'in_progress', period: 3, time: 'Q3 4:12' }, score: [71, 66], value: 137, standing: null, final: false } },
    history: [t('w', 'win', player, { result: { actual: 31, score: [100, 112] } }), t('l', 'loss', total), t('v', 'void', { ...player, name: 'Jaylen Brown' })] });
  it('follows open bets and filters the history by result and origin', async () => {
    serve(data);
    const screen = render(MyBets);
    await waitFor(() => expect(document.body.textContent).toContain('71–66'));
    expect(document.body.textContent).toContain('137 de 210,5');
    expect(document.body.textContent).toContain('+$9,00');
    await fireEvent.click(screen.getByRole('button', { name: /^Nulas/ }));
    expect(document.body.textContent).toContain('Jaylen Brown');
    expect(document.body.textContent).not.toContain('Jayson Tatum');
    await fireEvent.click(screen.getByRole('button', { name: 'Elegidas por ti' }));
    expect(document.body.textContent).toContain('No hay apuestas con ese resultado');
  });
  it('corrects a settled bet with a new movement', async () => {
    serve(data);
    const screen = render(MyBets);
    await waitFor(() => expect(screen.getAllByRole('button', { name: 'Corregir' })).toHaveLength(3));
    await fireEvent.click(screen.getAllByRole('button', { name: 'Corregir' })[0]);
    await fireEvent.click(screen.getByRole('button', { name: 'Anulada' }));
    await waitFor(() => expect(calls.at(-1)).toEqual(['POST', { type: 'correct', amountMinor: 0, ticketId: 'w', outcome: 'void' }]));
  });
});
