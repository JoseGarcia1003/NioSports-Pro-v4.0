// @vitest-environment node
import { beforeAll, describe, expect, it, vi } from 'vitest';
vi.mock('$env/dynamic/private', () => ({ env: {} }));
import { grade, headToHead, absences, absencePlayers, absenceTeam, clashHistory, compare, matchupTrends, prepare, vsOpponent } from '../../src/lib/nba/trends.js';
import { qValues, shrink, strengthOf, tCritical, tTest, validateTrend } from '../../src/lib/trends/contract.js';
import { shortName, trendText } from '../../src/lib/trends/text.js';
import { loadMessages } from '../../src/lib/i18n/index.js';
import evidence from '../../src/lib/nba/trend-evidence.json';

const SEASON = '2026-27';
const date = i => new Date(Date.UTC(2026, 9, 20) + i * 86400e3).toISOString().slice(0, 10);
const RIVALS = ['MIA', 'CHI', 'ATL', 'ORL', 'DET'];
// BOS plays 40 games; STAR (1) misses every fourth one and MATE (2) scores 24 then, 16 otherwise.
const rows = Array.from({ length: 40 }, (_, i) => ({ id: String(22600001 + i).padStart(10, '0'), date: date(i), opp: RIVALS[i % 5], home: i % 2 === 0, out: i % 4 === 3 }));
const wobble = i => (i % 3) - 1;
const player = (id, name, team, games) => ({ player_id: id, player_name: name, team, games: [...games].reverse() });
const star = player(1, 'Ana Star', 'BOS', rows.filter(r => !r.out).map((r, i) => [r.id, r.date, 'BOS', r.opp, r.home, 36, 30 + wobble(i), 8, 6, 3, SEASON]));
const mate = player(2, 'Jo Mate Jr.', 'BOS', rows.map((r, i) => [r.id, r.date, 'BOS', r.opp, r.home, 32, (r.out ? 24 : 16) + wobble(i), 5, 4, 2, SEASON]));
const teams = [
  { team: 'BOS', games: [...rows].reverse().map(r => [r.id, r.date, r.opp, r.home, r.out ? 100 : 115, 240, SEASON]) },
  ...RIVALS.map(t => ({ team: t, games: rows.filter(r => r.opp === t).reverse().map(r => [r.id, r.date, 'BOS', !r.home, 105, 240, SEASON]) }))
];
const input = { players: [star, mate], teams, results: [] };
const always = { repeats: true, k: 8 };
const meta = { asOf: '2026-12-01', provenance: { provider: 'stats.nba.com', fetchedAt: '2026-12-01T00:00:00Z' } };

describe('statistics', () => {
  it('matches known Student t values', () => {
    expect(tTest(2.228, 10)).toBeCloseTo(0.05, 3); expect(tTest(1.96, 1e6)).toBeCloseTo(0.05, 3); expect(tTest(0, 5)).toBeCloseTo(1);
    expect(tCritical(10)).toBeCloseTo(2.228, 3); expect(tCritical(2)).toBeCloseTo(4.303, 3);
  });
  it('corrects for the number of comparisons', () => {
    const q = qValues([0.01, 0.04, 0.03, 0.5]);
    [0.04, 0.16 / 3, 0.16 / 3, 0.5].forEach((v, i) => expect(q[i]).toBeCloseTo(v, 10));
    // One striking result among a thousand searches is what chance produces.
    expect(Math.min(...qValues([0.002, ...Array(999).fill(0.5)]))).toBeGreaterThan(0.2);
  });
  it('keeps part of a gap, or nothing when the kind did not repeat', () => { expect(shrink(8, 8, 8)).toBe(4); expect(shrink(8, 100, null)).toBe(0); });
  it('never calls solid a kind that does not repeat, whatever its q', () => {
    expect(strengthOf({ q: 0.001, n: 40, repeats: false })).toBe('anecdotal'); expect(strengthOf({ q: 0.001, n: 40, repeats: true })).toBe('solid');
    expect(strengthOf({ q: 0.001, n: 14, repeats: true })).toBe('emerging'); expect(strengthOf({ q: 0.001, n: 7, repeats: true })).toBe('anecdotal');
  });
});

describe('absences', () => {
  const data = prepare(input), [s, m] = data.players, games = data.teams.get('BOS');
  it('measures a teammate only in the games the star missed', () => {
    const t = grade(absencePlayers(s, [s, m], games, always), true, meta).find(x => x.metric === 'points');
    expect(t).toMatchObject({ subject: { id: 2 }, condition: { absent: [1] }, sample: { n: 10, hits: 10 }, tests: 3, strength: 'emerging' });
    expect(t.value).toBeCloseTo(24, 0); expect(t.baseline.value).toBeCloseTo(16, 0);
    expect(t.adjusted).toBeGreaterThan(t.baseline.value); expect(t.adjusted).toBeLessThan(t.value);
    expect(validateTrend(t)).toEqual({ ok: true, issues: [] });
  });
  it('gives the team record with and without him', () => {
    expect(absenceTeam(s, games, always).params).toMatchObject({ wins: 0, losses: 10, winsWith: 30, lossesWith: 0 });
  });
  it('does not count games before a player joined the team', () => {
    const late = { ...s, games: s.games.filter(g => g.date >= date(20)) };
    expect(absences(late, games).missed.every(g => g.date > date(20))).toBe(true);
    // Already there last season: an injury on opening day does count.
    const returning = { ...late, games: [...late.games, { ...late.games[0], season: '2025-26', date: '2026-04-01', gameId: 'x' }] };
    expect(absences(returning, games).missed.length).toBeGreaterThan(absences(late, games).missed.length);
  });
});

describe('rivals and results', () => {
  it('compares a player with himself against everyone else, season by season', () => {
    const [, m] = prepare(input).players, t = vsOpponent(m, 'MIA', evidence.kinds.vs_opponent).find(x => x.metric === 'points');
    expect(t.sample.n).toBe(8); expect(t.baseline.n).toBe(32); expect(t.evidence.every(e => e.opponent === 'MIA')).toBe(true);
    // What two seasons showed not to repeat adds nothing to the expected figure.
    expect(t.adjusted).toBeCloseTo(t.baseline.value, 10);
  });
  it('ignores seasons without enough games to know his usual figure', () => {
    const g = (season, pts) => ({ season, pts });
    expect(compare([g('a', 30)], Array(7).fill(g('a', 10)), x => x.pts)).toBeNull();
    expect(compare([g('a', 30), g('b', 30)], Array(8).fill(g('a', 10)), x => x.pts).n).toBe(1);
  });
  it('leaves out a box score sent while the game was being played', () => {
    const half = teams.map(t => ({ ...t, games: t.games.map(g => (g[0] === rows[0].id ? [...g.slice(0, 5), 120, SEASON] : g)) }));
    const data = prepare({ ...input, teams: half });
    expect(data.partial).toBe(1); expect(data.players[1].games).toHaveLength(39);
    const wrong = prepare({ ...input, results: [{ game_date: rows[1].date, home: rows[1].opp, visitor: 'BOS', home_pts: 105, visitor_pts: 116 }] });
    expect(wrong.partial).toBe(1);
  });
  it('tells the last ten meetings from the side that leads them', () => {
    const r = (i, home, visitor, hp, vp) => ({ game_id: i, season: SEASON, game_date: date(i), home, visitor, home_pts: hp, visitor_pts: vp, counts: true });
    const results = [...Array.from({ length: 12 }, (_, i) => r(i, i % 2 ? 'BOS' : 'NYK', i % 2 ? 'NYK' : 'BOS', i % 2 ? 90 : 110, i % 2 ? 100 : 105)), ...Array.from({ length: 10 }, (_, i) => r(20 + i, 'NYK', 'MIA', i < 5 ? 100 : 90, 95))];
    const t = headToHead(results, { home: 'BOS', visitor: 'NYK', day: date(39) }, evidence.kinds.h2h);
    expect(t).toMatchObject({ subject: { id: 'NYK' }, sample: { n: 10, hits: 10 }, params: { wins: 10, losses: 0 }, baseline: { value: 0.5, n: 10 } });
    expect(headToHead(results, { home: 'BOS', visitor: 'NYK', day: date(2) }, evidence.kinds.h2h)).toBeNull();
  });
  it('finds the historical band of a clash of records', () => {
    expect(clashHistory(25, evidence.clash.bands)).toMatchObject({ from: 20, to: 40 }); expect(clashHistory(100, evidence.clash.bands)).not.toBeNull(); expect(clashHistory(null, evidence.clash.bands)).toBeNull();
  });
});

describe('matchup and wording', () => {
  beforeAll(() => loadMessages('es'));
  const t = matchupTrends({ ...input, home: 'BOS', visitor: 'MIA', day: date(39), season: SEASON, evidence, meta });
  it('grades everything and keeps every game behind each trend', () => {
    const all = [...t.vsOpponent, ...t.absences.flatMap(a => [a.onTeam, ...a.onMates])].filter(Boolean);
    expect(all.length).toBeGreaterThan(5); expect(all.map(validateTrend).filter(v => !v.ok)).toEqual([]);
    expect(t.vsOpponent.every(x => x.strength === 'anecdotal')).toBe(true);
    // The last BOS game before the day is one the star played.
    expect(t.absences.find(a => a.player.id === 1)).toMatchObject({ missedLast: false });
  });
  it('writes a sentence with the figures', () => {
    const x = t.absences.find(a => a.player.id === 1).onMates.find(m => m.metric === 'points');
    expect(trendText(x)).toMatch(/^Sin Star, Jo Mate Jr\. sube de 1[56](,\d)? a 2[34](,\d)? puntos$/);
    expect(shortName('Nenê')).toBe('Nenê');
  });
});

it('publishes evidence that supports the labels', () => {
  for (const k of Object.values(evidence.kinds)) expect(k.repeats).toBe(k.interval[0] > 0 && k.share >= 0.25);
  expect(evidence.kinds.absence_player.repeats).toBe(true); expect(evidence.kinds.vs_opponent.repeats).toBe(false);
});
