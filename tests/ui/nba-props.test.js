import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, cleanup, waitFor, fireEvent } from '@testing-library/svelte';
// The board calls the APIs with the user's session; tests route it to the stubbed fetch.
vi.mock('$lib/services/authenticated-fetch.js', () => ({ authenticatedFetch: (url, options) => fetch(url, options) }));
import NbaPropsBoard from '../../src/lib/components/NbaPropsBoard.svelte';
import { resetNbaBoard } from '../../src/lib/stores/nba-board.js';

// newest first: [date, opp, home, min, pts, reb, ast, fg3m, season, team]
const g = (pts, fg3m = 2, season = '2026-27') => ['2026-10-30', 'CHI', true, 34, pts, 6, 5, fg3m, season, 'BOS'];
const payload = {
  day: '2026-11-01', statsThrough: '2026-10-30',
  games: [{ id: 1, datetime: '2026-11-01T20:30:00Z', home: 'ORL', visitor: 'BOS' }],
  players: [{ id: 7, name: 'Jayson Tatum', team: 'BOS', opp: 'ORL', home: false, gameId: 1, minutesL5: 36, games: [g(30, 3), g(28, 1), g(10, 0), g(26, 2), g(24, 4), g(20, 2, '2025-26')] }]
};
const respond = (body, status = 200) => vi.fn(async url => String(url).includes('/api/odds/') ? new Response('{}', { status: 503 }) : new Response(JSON.stringify(body), { status }));
afterEach(() => { cleanup(); resetNbaBoard(); vi.unstubAllGlobals(); });

describe('NBA props board', () => {
  it('shows each player with the reference line and hit rates', async () => {
    vi.stubGlobal('fetch', respond(payload));
    const screen = render(NbaPropsBoard);
    await waitFor(() => expect(screen.getByText('Jayson Tatum')).toBeTruthy());
    // PTS L10 median of [30,28,10,26,24,20] = 25 → reference 24,5 → L5 3/5, L10 3/6
    const table = screen.getByRole('table');
    expect(table.textContent).toContain('24,5');
    expect(table.textContent).toContain('60%');
    expect(table.textContent).toContain('50%');
    expect(screen.getByText(/no es la línea de una casa/)).toBeTruthy();
  });

  it('recomputes when the user moves the line and switches stat', async () => {
    vi.stubGlobal('fetch', respond(payload));
    const screen = render(NbaPropsBoard);
    await waitFor(() => expect(screen.getByText('Jayson Tatum')).toBeTruthy());
    await fireEvent.click(screen.getByRole('button', { name: 'Subir línea' }));
    expect(screen.getByRole('table').textContent).toContain('25');
    await fireEvent.click(screen.getByRole('button', { name: '3PM' }));
    expect(screen.getByRole('table').textContent).toContain('1,5');
  });

  it('shows the model estimate only with current statistics and a model for that market', async () => {
    const projections = { model: 'nba-props@1.0.0', stats: { pts: { mean: 26.4, variance: 60, interval80: [16, 37], calibration: null } } };
    const fresh = { ...payload, statsFresh: true, players: [{ ...payload.players[0], projections }] };
    vi.stubGlobal('fetch', respond(fresh));
    const screen = render(NbaPropsBoard);
    await waitFor(() => expect(screen.getByText('Jayson Tatum')).toBeTruthy());
    await fireEvent.click(screen.getByRole('button', { name: /Jayson Tatum/ }));
    const panel = screen.getByRole('region', { name: 'Estimación del modelo' });
    expect(panel.textContent).toContain('26,4');
    expect(panel.textContent).toContain('entre 16 y 37');
    expect(panel.textContent).toContain('No conoce lesiones');
    expect(panel.textContent).toContain('En prueba');
    expect(panel.textContent).toContain('todavía no ha demostrado ser más preciso que las casas');
    await fireEvent.click(screen.getByRole('button', { name: 'REB' }));
    expect(screen.queryByRole('region', { name: 'Estimación del modelo' })).toBeNull();
    cleanup(); resetNbaBoard();
    vi.stubGlobal('fetch', respond({ ...fresh, statsFresh: false }));
    const stale = render(NbaPropsBoard);
    await waitFor(() => expect(stale.getByText('Jayson Tatum')).toBeTruthy());
    await fireEvent.click(stale.getByRole('button', { name: /Jayson Tatum/ }));
    expect(stale.queryByRole('region', { name: 'Estimación del modelo' })).toBeNull();
  });

  it('opens the detail with L5/L10/L20/season', async () => {
    vi.stubGlobal('fetch', respond(payload));
    const screen = render(NbaPropsBoard);
    await waitFor(() => expect(screen.getByText('Jayson Tatum')).toBeTruthy());
    await fireEvent.click(screen.getByRole('button', { name: /Jayson Tatum/ }));
    const detail = screen.getByRole('complementary', { name: 'Detalle de Jayson Tatum' });
    expect(detail.textContent).toContain('Temporada');
    expect(detail.textContent).toContain('Lectura de los datos');
    expect(detail.textContent).toContain('No es una probabilidad ni una recomendación');
  });

  it('says what Pro adds when the server leaves it out, and keeps the free figures', async () => {
    vi.stubGlobal('fetch', vi.fn(async url => String(url).includes('/api/odds/') ? new Response('{}', { status: 503 }) : new Response(JSON.stringify(String(url).includes('/api/nba/player') ? { id: 7, games: [], teammates: null, locked: true } : { ...payload, locked: true }))));
    const screen = render(NbaPropsBoard);
    await fireEvent.click(await screen.findByRole('button', { name: new RegExp(payload.players[0].name) }));
    expect(await screen.findByText('Historial completo del jugador.')).toBeTruthy();
    expect(screen.getByText('Estimación del modelo por jugador.')).toBeTruthy();
    expect(screen.getAllByRole('link', { name: /Ver Pro/ })[0].getAttribute('href')).toBe('/pricing');
    expect(document.body.textContent).toContain('Lectura de los datos');
    expect(document.body.textContent).not.toContain('cargando historial');
  });
  it('never shows figures when the stats source fails', async () => {
    vi.stubGlobal('fetch', respond({ error: 'stats_unavailable' }, 503));
    const screen = render(NbaPropsBoard);
    await waitFor(() => expect(screen.getByText(/No mostramos cifras sin fuente/)).toBeTruthy());
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('shows the opponent defense rank and head-to-head splits from the full history', async () => {
    const withDefense = { ...payload, defense: { ORL: { games: 6, pts: 129, reb: 48, ast: 29, fg3m: 15 }, CHI: { games: 6, pts: 110, reb: 44, ast: 25, fg3m: 12 } } };
    const history = { id: 7, games: [['2026-04-12', 'ORL', false, 36, 31, 6, 5, 3, '2025-26', 'BOS'], ['2026-03-01', 'ORL', true, 34, 12, 6, 5, 1, '2025-26', 'BOS'], ...payload.players[0].games] };
    vi.stubGlobal('fetch', vi.fn(async url => String(url).includes('/api/odds/') ? new Response('{}', { status: 503 }) : new Response(JSON.stringify(String(url).includes('/api/nba/player') ? history : withDefense))));
    const screen = render(NbaPropsBoard);
    await waitFor(() => expect(screen.getByText('Jayson Tatum')).toBeTruthy());
    expect(screen.getByRole('table').textContent).toContain('DEF 1º');
    await fireEvent.click(screen.getByRole('button', { name: /Jayson Tatum/ }));
    const detail = screen.getByRole('complementary', { name: 'Detalle de Jayson Tatum' });
    await waitFor(() => expect(detail.textContent).toContain('vs ORL'));
    expect(detail.textContent).toContain('Defensa de ORL');
    expect(detail.textContent).toContain('1 de 2'); // 31 over, 12 under at line 24,5
  });

  it('switches to the under side, filters by venue and sorts by L10', async () => {
    const second = { ...payload.players[0], id: 8, name: 'Bench Shooter', home: true, minutesL5: 22, games: [g(10), g(12), g(30), g(9), g(11)] };
    vi.stubGlobal('fetch', respond({ ...payload, players: [...payload.players, second] }));
    const screen = render(NbaPropsBoard);
    await waitFor(() => expect(screen.getByText('Bench Shooter')).toBeTruthy());
    await fireEvent.click(screen.getByRole('button', { name: 'Menos de' }));
    // Tatum PTS line 24,5: L5 under = 2 of 5 → 40%
    expect(screen.getByRole('table').textContent).toContain('40%');
    await fireEvent.click(screen.getByRole('button', { name: 'Local' }));
    expect(screen.queryByText('Jayson Tatum')).toBeNull();
    await fireEvent.click(screen.getByRole('button', { name: 'Todos' , exact: true }));
    await fireEvent.change(screen.getByRole('combobox', { name: /Ordenar/ }), { target: { value: 'l10' } });
    const names = [...screen.getByRole('table').querySelectorAll('.player b')].map(b => b.textContent);
    expect(names.length).toBe(2);
  });

  it('uses the sportsbook points line when it exists and labels its source', async () => {
    const market = { source: 'The Odds API', fetchedAt: '2026-11-02T14:00:00Z', players: { 'jayson tatum': { name: 'Jayson Tatum', consensus: 27.5, books: [{}, {}, {}] } } };
    vi.stubGlobal('fetch', vi.fn(async url => new Response(JSON.stringify(String(url).includes('/api/odds/nba-player-points') ? market : payload))));
    const screen = render(NbaPropsBoard);
    await waitFor(() => expect(screen.getByRole('table').textContent).toContain('27,5'));
    expect(screen.getByRole('table').textContent).toContain('Casa');
    expect(screen.getByText(/línea real de puntos/)).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: 'REB' }));
    expect(screen.getByRole('table').textContent).toContain('Ref.');
  });
  it('splits the hit rate with and without a chosen teammate', async () => {
    const h = (id, pts) => ['2026-10-30', 'CHI', true, 34, pts, 6, 5, 2, '2026-27', 'BOS', id];
    const history = { id: 7, games: [h('g1', 30), h('g2', 28), h('g3', 10), h('g4', 26), h('g5', 24), h('g6', 20)],
      teammates: [{ id: 9, name: 'Jaylen Brown', minutes: 34, missed: 2, team: 'BOS', season: '2026-27', gameIds: ['g3', 'g5', 'g6', 'g4'] }] };
    vi.stubGlobal('fetch', vi.fn(async url => String(url).includes('/api/odds/') ? new Response('{}', { status: 503 }) : new Response(JSON.stringify(String(url).includes('/api/nba/player') ? history : payload))));
    const screen = render(NbaPropsBoard);
    await waitFor(() => expect(screen.getByText('Jayson Tatum')).toBeTruthy());
    await fireEvent.click(screen.getByRole('button', { name: /Jayson Tatum/ }));
    const select = await screen.findByRole('combobox', { name: /Sin compañero/ });
    await fireEvent.change(select, { target: { value: '9' } });
    const detail = screen.getByRole('complementary', { name: 'Detalle de Jayson Tatum' });
    // line 24,5: without (g1 30, g2 28) → 2 de 2; with (10, 26, 24, 20) → 1 de 4
    await waitFor(() => expect(detail.textContent).toContain('Sin Jaylen Brown'));
    expect(detail.textContent).toContain('2 de 2');
    expect(detail.textContent).toContain('1 de 4');
    expect(detail.textContent).toContain('Muestra pequeña');
  });
  it('shows what the opponent allows to the player position when positions exist', async () => {
    const withPos = { ...payload, players: [{ ...payload.players[0], position: 'F' }], defenseByPosition: { ORL: { F: { games: 6, pts: 41.5, reb: 15, ast: 7, fg3m: 5 } }, CHI: { F: { games: 6, pts: 36, reb: 13, ast: 6, fg3m: 4 } } } };
    vi.stubGlobal('fetch', respond(withPos));
    const screen = render(NbaPropsBoard);
    await waitFor(() => expect(screen.getByText('Jayson Tatum')).toBeTruthy());
    await fireEvent.click(screen.getByRole('button', { name: /Jayson Tatum/ }));
    const detail = screen.getByRole('complementary', { name: 'Detalle de Jayson Tatum' });
    expect(detail.textContent).toContain('Contra aleros (F)');
    expect(detail.textContent).toContain('41,5');
    expect(detail.textContent).toContain('1º de 2');
  });
  it('shows team points and the game total against the market line in Mercado de puntos', async () => {
    const tg = (pf, pa) => ['2026-10-30', 'CHI', true, pf, pa, '2026-27'];
    const withTeams = { ...payload, games: [{ ...payload.games[0], homeName: 'Orlando Magic', visitorName: 'Boston Celtics' }],
      teams: { BOS: [tg(120, 110), tg(118, 100), tg(105, 99), tg(125, 111), tg(112, 108)], ORL: [tg(101, 104), tg(99, 110), tg(108, 96), tg(110, 115), tg(97, 102)] } };
    const totals = { source: 'The Odds API', fetchedAt: '2026-11-01T20:00:00Z', events: [{ home: 'Orlando Magic', away: 'Boston Celtics', commenceTime: '2026-11-01T20:30:00Z', consensus: 211.5, books: [{}, {}, {}] }] };
    vi.stubGlobal('fetch', vi.fn(async url => String(url).includes('/api/odds/nba-totals') ? new Response(JSON.stringify(totals)) : String(url).includes('/api/odds/') ? new Response('{}', { status: 503 }) : new Response(JSON.stringify(withTeams))));
    const screen = render(NbaPropsBoard, { props: { mode: 'teams' } });
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Mercado de puntos');
    const teams = await screen.findByRole('region', { name: 'Props de equipo' });
    expect(screen.queryByText('Jayson Tatum')).toBeNull(); // players live in their own section
    await waitFor(() => expect(teams.textContent).toContain('211,5'));
    expect(teams.textContent).toContain('Casa');
    // One game: its analysis opens by itself. BOS totals 230, 218, 204, 236, 220 vs 211,5 → 4 of 5; BOS points ref: median(120,118,105,125,112)=118 → 118,5 → 2/5
    expect(teams.textContent).toContain('Total del partido');
    expect(teams.textContent).toContain('4/5');
    expect(teams.textContent).toContain('Puntos de BOS');
    expect(teams.textContent).toContain('118,5');
    await fireEvent.click(screen.getByRole('button', { name: 'Subir línea del total' }));
    expect(teams.textContent).toContain('212');
    expect(teams.textContent).toContain('Tuya');
  });
  it('shows the games model beside the books, by period, and says where it is not proven', async () => {
    const tg = (pf, pa) => ['2026-10-30', 'CHI', true, pf, pa, '2026-27', 28, 27, 55, 54, 27, 27, 30, 29, 25, 26];
    const period = (total, margin, win) => ({ total: { mean: total, sd: 18 }, margin: { mean: margin, sd: 13 }, home: { mean: (total + margin) / 2, sd: 11 }, visitor: { mean: (total - margin) / 2, sd: 11 }, win });
    const body = { ...payload, teamsFresh: true, teamsThrough: '2026-10-30', games: [{ ...payload.games[0], homeName: 'Orlando Magic', visitorName: 'Boston Celtics' }], teams: { BOS: [tg(120, 110)], ORL: [tg(101, 104)] },
      gameForecasts: { model: 'nba-games@1.0.0', proven: { game: { total: false, margin: true, home: true, visitor: true }, q3: { total: true, margin: true, home: true, visitor: true } },
        games: { 1: { periods: { game: period(221, -5, { home: 0.35, draw: 0, visitor: 0.65 }), q3: period(56, 1, { home: 0.51, draw: 0.05, visitor: 0.44 }) } } } } };
    const totals = { source: 'The Odds API', fetchedAt: '2026-11-01T20:00:00Z', events: [{ home: 'Orlando Magic', away: 'Boston Celtics', commenceTime: '2026-11-01T20:30:00Z', consensus: 221.5, spread: 4.5, homeChance: 0.38, books: [{}, {}, {}] }] };
    const serve = b => vi.stubGlobal('fetch', vi.fn(async url => String(url).includes('/api/odds/nba-totals') ? new Response(JSON.stringify(totals)) : String(url).includes('/api/odds/') ? new Response('{}', { status: 503 }) : new Response(JSON.stringify(b))));
    serve(body);
    const screen = render(NbaPropsBoard, { props: { mode: 'teams' } });
    const model = await screen.findByRole('region', { name: 'Estimación del modelo' });
    await waitFor(() => expect(model.textContent).toContain('hándicap de +4,5'));
    expect(model.textContent).toMatch(/BOS 65\s?%/);
    expect(model.textContent).toContain('Margen esperado: BOS por 5,0');
    expect(model.textContent).toMatch(/ORL gana con 38\s?%/);
    const total = screen.getByRole('button', { name: 'Total del partido' }).parentElement;
    expect(total.textContent).toMatch(/221,0.*49\s?%/); // a touch below the 221,5 line
    // The books' total and handicap imply 113 for BOS and 108,5 for ORL.
    expect(screen.getByRole('button', { name: 'Puntos de BOS' }).parentElement.textContent).toMatch(/113,5.*Implícita/);
    expect(screen.getByRole('region', { name: 'Qué respalda este lado' }).textContent).toContain('aún no mejora al promedio de la liga');
    expect(model.textContent).toContain('Modelo en prueba');
    await fireEvent.click(screen.getByRole('button', { name: '3.er cuarto' }));
    const third = screen.getByRole('region', { name: 'Estimación del modelo' });
    expect(third.textContent).toContain('Empate');
    expect(screen.getByRole('region', { name: 'Qué respalda este lado' }).textContent).not.toContain('aún no mejora');
    expect(third.textContent).not.toContain('Las casas');
    cleanup(); resetNbaBoard();
    serve({ ...body, teamsFresh: false });
    const stale = render(NbaPropsBoard, { props: { mode: 'teams' } });
    await stale.findByRole('region', { name: 'Props de equipo' });
    expect(stale.queryByRole('region', { name: 'Estimación del modelo' })).toBeNull();
  });
  it('compares every game and opens one across the page, with its season, ranks and reasons', async () => {
    const tg = (d, opp, home, pf, pa) => [`2026-10-${d}`, opp, home, pf, pa, '2026-27', 28, 27, 55, 54, 27, 27, 30, 29, 25, 26];
    const list = [30, 28, 26, 24, 22, 20].map((d, i) => tg(d, 'CHI', i % 2 === 0, 104 + i, 101)), rank = (value, r) => ({ value, rank: r });
    const second = { id: 2, datetime: '2026-11-01T22:30:00Z', home: 'MIA', visitor: 'NYK', homeName: 'Miami Heat', visitorName: 'New York Knicks' };
    const body = { ...payload, teamsFresh: true, teamsThrough: '2026-10-30', games: [payload.games[0], second], teams: { BOS: list, ORL: list, MIA: list, NYK: list } };
    const context = { games: { 1: { home: { restDays: 1 }, visitor: { restDays: 0 }, meetings: [], detail: { season: { BOS: list, ORL: list }, of: 30, league: { game: 113.4 }, ranks: { BOS: { game: { for: rank(118.2, 3), against: rank(109, 25) } }, ORL: { game: { for: rank(107.1, 28), against: rank(110.6, 21) } } }, meetings: [tg(18, 'BOS', true, 99, 120), tg(16, 'BOS', false, 101, 98)] } } } };
    const asked = [];
    vi.stubGlobal('fetch', vi.fn(async url => { asked.push(String(url)); return String(url).includes('/api/odds/') ? new Response('{}', { status: 503 }) : new Response(JSON.stringify(String(url).includes('/api/nba/context') ? context : body)); }));
    const screen = render(NbaPropsBoard, { props: { mode: 'teams' } });
    await fireEvent.click(await screen.findByRole('button', { name: 'Ver análisis de BOS @ ORL' }));
    const clash = await screen.findByRole('region', { name: 'Ataque contra defensa' });
    expect(asked.filter(u => u.includes('/api/nba/context'))).toEqual(['/api/nba/context?game=1']);
    expect(clash.textContent).toContain('3.º de 30 en puntos anotados');
    expect(screen.getByRole('region', { name: 'Entre ellos' }).textContent).toContain('219');
    // Choosing a team changes the games and the reasons; ORL's rival played the day before.
    await fireEvent.click(screen.getByRole('button', { name: 'Puntos de ORL' }));
    const reading = screen.getByRole('region', { name: 'Qué respalda este lado' });
    expect(reading.textContent).toContain('BOS jugó el día anterior');
    expect(reading.textContent).toMatch(/53\s?%en 1\.?385 casos/);
    expect(screen.getByRole('img', { name: /Puntos que permite BOS/ })).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: /Todos los partidos/ }));
    expect(screen.getByRole('button', { name: 'Ver análisis de NYK @ MIA' })).toBeTruthy();
  });
});
