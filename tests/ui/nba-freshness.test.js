import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, cleanup, waitFor, fireEvent, within } from '@testing-library/svelte';
vi.mock('$lib/services/authenticated-fetch.js', () => ({ authenticatedFetch: (url, options) => fetch(url, options) }));
import NbaPropsBoard from '../../src/lib/components/NbaPropsBoard.svelte';
import { resetNbaBoard } from '../../src/lib/stores/nba-board.js';
import NbaWorkspace from '../../src/lib/components/NbaWorkspace.svelte';
import { pollLive } from '../../src/lib/stores/nba-today.js';

afterEach(() => { cleanup(); resetNbaBoard(); vi.unstubAllGlobals(); vi.useRealTimers(); });
const row = pts => ['2026-10-30', 'CHI', true, 34, pts, 6, 5, 2, '2026-27', 'BOS'];
// [date, opp, home, for, against, season, q1For, q1Against, h1For, h1Against]
const team = (pf, pa) => ['2026-12-22', 'CHI', true, pf, pa, '2026-27', 30, 20, 60, 45];
const board = {
  day: '2026-12-24', statsThrough: '2026-10-30', statsFresh: false, teamsThrough: '2026-12-22', teamsFresh: true, teamsSource: 'balldontlie',
  games: [{ id: 1, datetime: '2026-12-24T20:30:00Z', status: 'in_progress', home: 'ORL', visitor: 'BOS' }],
  players: [{ id: 7, name: 'Jayson Tatum', team: 'BOS', opp: 'ORL', home: false, gameId: 1, minutesL5: 36, games: [30, 28, 10, 26, 24].map(row) }],
  teams: { BOS: [team(120, 100), team(118, 99)], ORL: [team(110, 100), team(108, 99)] }
};
const serve = answers => vi.stubGlobal('fetch', vi.fn(async url => {
  const hit = Object.entries(answers).find(([k]) => String(url).includes(k));
  return hit ? new Response(JSON.stringify(hit[1]), { headers: { 'X-Data-Source': 'balldontlie' } }) : new Response('{}', { status: 503 });
}));

describe('late data is never presented as current', () => {
  it('warns above the players board and withholds the verdict', async () => {
    serve({ '/api/nba/props': board });
    const screen = render(NbaPropsBoard);
    await screen.findByText('Jayson Tatum');
    expect(screen.getByRole('note').textContent).toContain('30 de octubre de 2026');
    await fireEvent.click(screen.getByRole('button', { name: /Jayson Tatum/ }));
    const detail = screen.getByRole('complementary', { name: 'Detalle de Jayson Tatum' });
    expect(detail.textContent).toContain('Sin veredicto');
    expect(detail.textContent).not.toContain('Favorable');
  });
  it('shows no warning when the statistics are current', async () => {
    serve({ '/api/nba/props': { ...board, statsFresh: true } });
    const screen = render(NbaPropsBoard);
    await screen.findByText('Jayson Tatum');
    expect(screen.queryByRole('note')).toBeNull();
  });
});

it('the points market offers halves and quarters, and a started game shows its state', async () => {
  serve({ '/api/nba/props': board });
  const screen = render(NbaPropsBoard, { mode: 'teams' });
  const periods = await screen.findByRole('group', { name: 'Periodo' });
  const region = screen.getByRole('region', { name: 'Props de equipo' });
  expect(region.textContent).toContain('22 de diciembre');
  expect(region.textContent).toContain('En juego');
  const before = region.textContent;
  await fireEvent.click(within(periods).getByRole('button', { name: '1.er cuarto' }));
  expect(region.textContent).not.toBe(before);
  expect(region.textContent).toContain('No consultamos líneas de casas para este periodo');
  expect(region.textContent).toContain('30,5');
});

const listed = { id: 9, status: '4th Qtr', status_state: 'in_progress', period: 4, time: 'Q4 3:39', datetime: '2026-12-24T00:30:00Z', home_team_score: 101, visitor_team_score: 97,
  home_team: { full_name: 'Orlando Magic', name: 'Magic', abbreviation: 'ORL' }, visitor_team: { full_name: 'Boston Celtics', name: 'Celtics', abbreviation: 'BOS' } };
const form = (t, o) => ({ team: t, record: { w: 18, l: 14 }, venue: { w: 9, l: 5 }, last10: { w: 7, l: 3 }, streak: { won: true, n: 4 }, restDays: 0, gamesLast7: 3, ptsFor: 112.1, ptsAgainst: 110.2, total: 222.3, firstHalf: 55, firstQuarter: 27, recent: [], ...o });

it('the match shows its live clock and how both teams arrive', async () => {
  serve({ '/api/nba/schedule': { data: [listed] }, '/api/nba/context': { through: '2026-12-23', games: { 9: { home: form('ORL'), visitor: form('BOS', { restDays: null }), meetings: [{ date: '2026-11-13', home: 'BOS', visitor: 'ORL', homePts: 119, visitorPts: 110, overtime: false }] } } } });
  const screen = render(NbaWorkspace);
  const report = await screen.findByRole('region', { name: 'Contexto del partido' });
  expect(report.textContent).toContain('C4 · 3:39');
  await waitFor(() => expect(report.textContent).toContain('18-14'));
  expect(report.textContent).toContain('Jugó el día anterior');
  expect(report.textContent).toMatch(/entre ellos/i);
});
it('the calendar stands on its own when the preview is unavailable', async () => {
  serve({ '/api/nba/schedule': { data: [listed] } });
  const screen = render(NbaWorkspace);
  const report = await screen.findByRole('region', { name: 'Contexto del partido' });
  expect(report.textContent).toContain('Orlando Magic');
  expect(report.textContent).not.toContain('Balance');
});

it('refreshes live scores once a minute only while something is live', () => {
  vi.useFakeTimers();
  const refresh = vi.fn(); let live = true;
  const stop = pollLive(() => live, refresh);
  vi.advanceTimersByTime(121e3); expect(refresh).toHaveBeenCalledTimes(2);
  live = false; vi.advanceTimersByTime(300e3); expect(refresh).toHaveBeenCalledTimes(2);
  live = true; stop(); vi.advanceTimersByTime(300e3); expect(refresh).toHaveBeenCalledTimes(2);
});
