import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/svelte';
const fetchMock = vi.hoisted(() => vi.fn());
vi.mock('$lib/services/authenticated-fetch.js', () => ({ authenticatedFetch: fetchMock }));
import NbaTrends from '../../src/lib/components/NbaTrends.svelte';
import { loadMessages } from '../../src/lib/i18n/index.js';
import evidence from '../../src/lib/nba/trend-evidence.json';

const games = i => Array.from({ length: i }, (_, k) => ({ eventId: String(k), date: `2026-11-${String(20 - k).padStart(2, '0')}`, opponent: 'MIA', home: true, minutes: 33, value: 24 }));
const trend = (kind, metric, name, extra = {}) => ({ id: `${kind}:${metric}:${name}`, sport: 'nba', kind, subject: { type: 'player', id: name, name, team: 'SAS' }, opponent: { id: 'OKC', name: 'OKC' }, metric, condition: { absent: [1] },
  sample: { n: 16, hits: 16, from: '2026-11-05', to: '2026-11-20' }, value: 24.2, baseline: { value: 16.3, n: 40, key: 'k' }, adjusted: 20.6, interval: [4, 12], q: 0.01, tests: 90, strength: 'solid', evidence: games(16),
  textKey: `trend.${kind}`, params: { absent: 'Victor Wembanyama', minutes: 33, usualMinutes: 30 }, asOf: '2026-12-23', ...extra });
const body = { home: 'OKC', visitor: 'SAS', fromSeason: '2025-26', through: '2026-12-23', resultsThrough: '2026-12-23', stale: false, partial: 5, historyComplete: true, evidence: { ...evidence, clashGames: evidence.clash.n },
  meetings: [{ date: '2026-10-20', home: 'SAS', homePts: 104, visitorPts: 116 }], h2h: null, venue: { home: null, visitor: null, gap: null, history: null },
  vsOpponent: [trend('vs_opponent', 'points', 'Stephon Castle', { strength: 'anecdotal', adjusted: 16.3 })],
  absences: [{ team: 'SAS', player: { id: 1, name: 'Victor Wembanyama' }, missed: 21, missedLast: true, onTeam: null, onMates: [trend('absence_player', 'points', "De'Aaron Fox"), trend('absence_player', 'assists', 'Stephon Castle', { strength: 'emerging' })] }] };

beforeEach(async () => {
  await loadMessages('es');
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ data: [] }), { headers: { 'X-Data-Source': 'balldontlie' } })));
  fetchMock.mockImplementation(async () => new Response(JSON.stringify(body)));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); fetchMock.mockReset(); });

it('without games still opens a matchup, with the sentence, the sample and the last game missed', async () => {
  const screen = render(NbaTrends);
  await screen.findByText('Sin Wembanyama, De\'Aaron Fox sube de 16,3 a 24,2 puntos');
  expect(screen.getByText(/Wembanyama no jugó el último partido de SAS/)).toBeTruthy();
  expect(screen.getAllByText('16 partidos').length).toBeGreaterThan(0);
  expect(screen.getByText(/Dejamos fuera 5 partidos/)).toBeTruthy();
});
it('offers no expected figure for a player against a rival', async () => {
  const screen = render(NbaTrends);
  const row = (await screen.findByText('Stephon Castle')).closest('details');
  expect(row.textContent).toContain('Dato histórico'); expect(row.textContent).not.toContain('Esperable');
});
it('switches the statistic and the matchup', async () => {
  const screen = render(NbaTrends);
  await screen.findByText("De'Aaron Fox");
  await fireEvent.click(screen.getAllByRole('button', { name: 'asistencias' })[0]);
  expect(screen.queryByText("De'Aaron Fox")).toBeNull();
  await fireEvent.change(screen.getByLabelText('Local'), { target: { value: 'LAL' } });
  await waitFor(() => expect(fetchMock.mock.calls.at(-1)[0]).toContain('home=LAL'));
});
it('says so when the data is unavailable', async () => {
  fetchMock.mockImplementation(async () => new Response('{}', { status: 503 }));
  const screen = render(NbaTrends);
  await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('No mostramos cifras sin fuente'));
});
