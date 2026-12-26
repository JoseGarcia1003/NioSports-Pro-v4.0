import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/svelte';
vi.mock('$lib/services/authenticated-fetch.js', () => ({ authenticatedFetch: (url, options) => fetch(url, options) }));
import PlayerProfile from '../../src/lib/components/PlayerProfile.svelte';
import GameReport from '../../src/lib/components/GameReport.svelte';
import { authStore } from '../../src/lib/stores/auth.js';
import { resetNbaBoard } from '../../src/lib/stores/nba-board.js';
import { resetNbaSeason } from '../../src/lib/stores/nba-season.js';

const row = (id, name, team, pts) => ({ id, name, team, gp: 10, pts, reb: 5, ast: 4, fg3m: 2, min: 33 });
const stats = { season: '2026-27', through: '2026-12-23', stale: false, seasons: ['2026-27'], standings: { E: [], W: [] }, teams: [], players: [row(7, 'Jayson Tatum', 'BOS', 27.4), row(8, 'Paolo Banchero', 'ORL', 24)] };
const game = (o = {}) => ({ id: 1, datetime: '2099-01-01T01:00:00Z', status: 'x', status_state: 'scheduled', period: 0, home_team: { abbreviation: 'ORL', full_name: 'Orlando Magic', name: 'Magic' }, visitor_team: { abbreviation: 'BOS', full_name: 'Boston Celtics', name: 'Celtics' }, ...o });
const g = (pts, i) => [`2026-12-${String(23 - i).padStart(2, '0')}`, i % 2 ? 'ORL' : 'CHI', i % 2 === 0, 34, pts, 6, 5, 2, '2026-27', 'BOS', `g${i}`, 1, 1, 1];
const games = [30, 28, 10, 26, 24, 20, 31, 22, 27, 29, 18, 25].map(g);
const mean = v => ({ mean: v, variance: v * 2, interval80: [Math.round(v / 2), Math.round(v * 1.5)], calibration: null });
const period = { total: { mean: 221.4, sd: 18 }, margin: { mean: 3.1, sd: 13 }, home: { mean: 112.2, sd: 11 }, visitor: { mean: 109.2, sd: 11 }, win: { home: 0.59, draw: 0, visitor: 0.41 } };
const board = { day: '2026-12-25', statsFresh: true, teamsFresh: true, statsThrough: '2026-12-23', games: [{ id: 1, home: 'ORL', visitor: 'BOS', homeName: 'Orlando Magic', visitorName: 'Boston Celtics', datetime: '2099-01-01T01:00:00Z' }],
  players: [{ id: 7, name: 'Jayson Tatum', team: 'BOS', opp: 'ORL', home: false, gameId: 1, minutesL5: 36, games, projections: { model: 'm', stats: { pts: mean(26.4), reb: mean(8.1) } } }], teams: null, gameForecasts: { proven: {}, games: { 1: { periods: { game: period } } } } };

let answers;
const stub = () => vi.stubGlobal('fetch', vi.fn(async url => {
  const path = String(url).split('?')[0];
  const a = answers[path];
  if (!a) return new Response('{}', { status: 503 });
  return new Response(JSON.stringify(a.body ?? a), { status: a.status ?? 200, headers: { 'X-Data-Source': 'balldontlie' } });
}));
const signIn = () => authStore.setUser({ uid: 'u', getIdToken: async () => 't' });
beforeEach(() => {
  answers = { '/api/nba/stats': stats, '/api/nba/schedule': { data: [game()] }, '/api/nba/player': { id: 7, name: 'Jayson Tatum', position: 'F-G', games, teammates: [] }, '/api/nba/props': board, '/api/nba/game': { game: game(), day: '2026-12-25', offset: 0, fetchedAt: '2026-12-25T20:00:00Z', box: null } };
  Element.prototype.scrollIntoView = vi.fn(); // jsdom has no layout
  stub();
});
afterEach(() => { cleanup(); resetNbaBoard(); resetNbaSeason(); authStore.setUser(null); vi.unstubAllGlobals(); });

describe('player page', () => {
  it('studies any market of the player and follows the line', async () => {
    signIn();
    const screen = render(PlayerProfile, { id: 7 });
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('Tatum'));
    expect(screen.container.textContent).toContain('27,4');
    await waitFor(() => expect(screen.getByRole('link', { name: /@ ORL/ }).getAttribute('href')).toBe('/sports/nba/partido/1'));
    await waitFor(() => expect(screen.getByRole('region', { name: 'Estimación del modelo' }).textContent).toContain('26,4'));
    // Median of the last ten (26,5) → reference 26,5: five of ten above it.
    expect(screen.getByRole('button', { name: /^L10/ }).textContent).toContain('5 de 10');
    await fireEvent.click(screen.getByRole('button', { name: 'Subir línea' }));
    expect(screen.container.textContent).toContain('Línea ajustada por ti');
    await fireEvent.click(screen.getByRole('button', { name: 'Restablecer' }));
    await fireEvent.click(screen.getByRole('button', { name: /^L5/ }));
    expect(screen.getByRole('img', { name: /Últimos 5 partidos/ })).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: 'Rebotes' }));
    expect(screen.getByRole('heading', { name: 'Rebotes' })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Estimación del modelo' }).textContent).toContain('8,1');
  });
  it('saves the prop on screen as a bet', async () => {
    signIn();
    const screen = render(PlayerProfile, { id: 7 });
    await fireEvent.click(await screen.findByRole('button', { name: 'Guardar apuesta' }));
    expect(screen.getByRole('dialog').textContent).toContain('Jayson Tatum: más de 26,5 puntos');
  });
  it('says what the Pro plan adds and studies the recent games without it', async () => {
    signIn();
    answers['/api/nba/player'] = { id: 7, games: [], teammates: null, locked: true };
    answers['/api/nba/props'] = { ...board, locked: true, gameForecasts: null, players: [{ ...board.players[0], projections: null }] };
    const screen = render(PlayerProfile, { id: 7 });
    await waitFor(() => expect(screen.getByText('Historial completo del jugador.')).toBeTruthy());
    await waitFor(() => expect(screen.getByText('Estimación del modelo por jugador.')).toBeTruthy());
    expect(screen.getByRole('button', { name: /^L10/ }).textContent).toContain('5 de 10');
    expect(screen.queryByRole('heading', { name: 'Según las circunstancias' })).toBeNull();
  });
  it('gives no estimate nor verdict on old statistics', async () => {
    signIn(); answers['/api/nba/props'] = { ...board, statsFresh: false }; answers['/api/nba/stats'] = { ...stats, stale: true };
    const screen = render(PlayerProfile, { id: 7 });
    await waitFor(() => expect(screen.getByText('Sin veredicto')).toBeTruthy());
    expect(screen.queryByRole('region', { name: 'Estimación del modelo' })).toBeNull();
    expect(screen.getByRole('note').textContent).toContain('atrasadas');
  });
  it('shows visitors the season and asks for the account for the rest', async () => {
    const screen = render(PlayerProfile, { id: 7 });
    await waitFor(() => expect(screen.getByRole('link', { name: 'Entrar o crear cuenta' })).toBeTruthy());
    expect(screen.container.textContent).toContain('27,4');
    expect(fetch.mock.calls.some(([u]) => /\/api\/nba\/(player|props)/.test(String(u)))).toBe(false);
  });
  it('says so when the player does not exist', async () => {
    const screen = render(PlayerProfile, { id: 404 });
    await waitFor(() => expect(screen.getByText('No encontramos a este jugador')).toBeTruthy());
  });
});

describe('game page', () => {
  it('joins the model, the players and the stars of the game', async () => {
    signIn();
    const screen = render(GameReport, { id: 1 });
    await waitFor(() => expect(screen.getByRole('region', { name: 'Lo que espera el modelo' })).toBeTruthy());
    expect(screen.getByRole('region', { name: 'Lo que espera el modelo' }).textContent).toContain('221,4');
    const players = screen.getByRole('region', { name: 'Jugador por jugador' });
    expect(players.textContent).toContain('26,4');
    expect(players.querySelector('a[href="/sports/nba/jugador/7"]')).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Las figuras, frente a frente' }).textContent).toContain('Banchero');
  });
  it('says who is out, next to the players and the stars, and admits when it does not know', async () => {
    signIn();
    const out = { id: 7, name: 'Jayson Tatum', team: 'BOS', status: 'Out', kind: 'out', returnDay: '2026-12-28' };
    answers['/api/nba/props'] = { ...board, players: [{ ...board.players[0], injury: out }] };
    answers['/api/nba/game'].injuries = { fetchedAt: '2026-12-25T20:00:00Z', teams: { BOS: [out], ORL: [] } };
    const screen = render(GameReport, { id: 1 });
    const report = await screen.findByRole('region', { name: 'Bajas y dudas' });
    expect(report.textContent).toMatch(/Jayson Tatum.*Regreso previsto.*28.*Baja/);
    expect(report.textContent).toContain('Nadie de este equipo figura en el parte.');
    await waitFor(() => expect(screen.getByRole('region', { name: 'Jugador por jugador' }).textContent).toContain('Baja'));
    expect(screen.getByRole('region', { name: 'Las figuras, frente a frente' }).textContent).toMatch(/Jayson Tatum\s+Baja/);
    cleanup(); delete answers['/api/nba/game'].injuries;
    const blind = render(GameReport, { id: 1 });
    await waitFor(() => expect(blind.getByRole('region', { name: 'Las figuras, frente a frente' }).textContent).toContain('No sabemos si juegan'));
    expect(blind.queryByRole('region', { name: 'Bajas y dudas' })).toBeNull();
  });
  it('shows the statistics live, also of a player without a page yet', async () => {
    const p = (id, name, pts) => ({ id, name, min: 20, pm: 3, pts, reb: 1, ast: 2, fgm: 4, fga: 9, fg3m: 1, fg3a: 3, stl: 0, blk: 0, tov: 1 });
    answers['/api/nba/game'] = { ...answers['/api/nba/game'], game: game({ status_state: 'in_progress', status: '3rd Qtr', period: 3, home_team_score: 60, visitor_team_score: 58 }), box: { visitor: [p(7, 'Jayson Tatum', 22)], home: [p(null, 'Somebody New', 11)], source: 'balldontlie' } };
    const screen = render(GameReport, { id: 1 });
    const box = await screen.findByRole('region', { name: 'Estadísticas del partido' });
    expect(box.textContent).toContain('Fuente: balldontlie. En vivo');
    expect(box.querySelectorAll('tbody a')).toHaveLength(1);
    expect(box.textContent).toContain('Somebody New');
  });
  it('opens the bet slip with every market of the game', async () => {
    signIn();
    const screen = render(GameReport, { id: 1 });
    await fireEvent.click(await screen.findByRole('button', { name: 'Guardar apuesta' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Gana ORL' }));
    expect(screen.getByRole('dialog').textContent).toContain('Gana ORL');
  });
  it('explains the closed forecast on the free plan and keeps the players', async () => {
    signIn(); answers['/api/nba/props'] = { ...board, locked: true, gameForecasts: null };
    const screen = render(GameReport, { id: 1 });
    await waitFor(() => expect(screen.getByText('Estimación del modelo por partido.')).toBeTruthy());
    expect(screen.getByRole('region', { name: 'Jugador por jugador' })).toBeTruthy();
  });
  it('replaces the forecast with the box score once finished', async () => {
    const p = (id, name) => ({ id, name, min: 34, pts: 31, reb: 8, ast: 5, fgm: 11, fga: 20, fg3m: 3, fg3a: 8, stl: 1, blk: 0, tov: 2, pm: 6 });
    answers['/api/nba/game'] = { game: game({ status: 'Final', status_state: 'final', period: 4, home_team_score: 100, visitor_team_score: 110 }), day: '2026-11-20', offset: null, fetchedAt: null, box: { home: [p(8, 'Paolo Banchero')], visitor: [p(7, 'Jayson Tatum')] } };
    const screen = render(GameReport, { id: 1 });
    await waitFor(() => expect(screen.getByRole('region', { name: 'Estadísticas de BOS' })).toBeTruthy());
    expect(screen.getByRole('region', { name: 'Estadísticas de BOS' }).textContent).toContain('+6');
    expect(screen.queryByRole('link', { name: 'Entrar o crear cuenta' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Las figuras, frente a frente' })).toBeNull();
  });
  it('tells a missing game from a source that fails', async () => {
    answers['/api/nba/game'] = { status: 404, body: { error: 'game_not_found' } };
    const missing = render(GameReport, { id: 5 });
    await waitFor(() => expect(missing.getByText('No encontramos este partido')).toBeTruthy());
    cleanup(); answers['/api/nba/game'] = { status: 503, body: {} };
    const down = render(GameReport, { id: 5 });
    await waitFor(() => expect(down.getByRole('alert').textContent).toContain('sin fuente'));
  });
});
