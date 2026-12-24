// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
vi.mock('$env/dynamic/private', () => ({ env: {} }));
import { applyTennisMatch, createTennisState, levelOn, winChance } from '../../src/lib/models/tennis-elo.js';
import { drawMatches, playerKey, setPlan, unpackTour, withDraws, replayTour, pack, playerMatches } from '../../src/lib/sports/tennis/tour.js';
import { pairFaces, playerFace } from '../../src/lib/sports/tennis/players.js';
import { tennisGames, tennisPlayers, tennisRanking, tennisStats, tennisTrends } from '../../src/lib/server/tennis.js';
import { footballGames, footballPlayers, footballStats, footballTable, footballTrends } from '../../src/lib/server/football.js';
import { mlbGames, mlbPlayers, mlbStats, mlbTable, mlbTrends } from '../../src/lib/server/mlb.js';
import { LEAGUES } from '../../src/lib/sports/football/leagues.js';
import tennisEval from '../../src/lib/models/evaluations/tennis-elo-1.0.0.json';
import footballEval from '../../src/lib/models/evaluations/football-goals-1.0.0.json';
import mlbEval from '../../src/lib/models/evaluations/mlb-runs-1.0.0.json';

const NOW = Date.parse('2026-12-24T18:00:00Z'), match = { surface: 'clay', date: '2026-01-10' };

describe('tennis level', () => {
  it('starts even, moves with each result and more on the surface played', () => {
    const s = createTennisState(); expect(winChance(s, { a: 'x', b: 'y', surface: 'hard' })).toBe(.5);
    for (let i = 0; i < 6; i++) applyTennisMatch(s, { winner: 'x', loser: 'y', ...match });
    const clay = winChance(s, { a: 'x', b: 'y', surface: 'clay' }), hard = winChance(s, { a: 'x', b: 'y', surface: 'hard' });
    expect(clay).toBeGreaterThan(hard); expect(hard).toBeGreaterThan(.5);
    expect(winChance(s, { a: 'x', b: 'y', surface: 'clay' }) + winChance(s, { a: 'y', b: 'x', surface: 'clay' })).toBeCloseTo(1, 10);
    expect(winChance(s, { a: 'x', b: 'y', surface: 'clay', bestOf: 5 })).toBeGreaterThan(clay);
    expect(levelOn(s.players.x, 'clay', '2026-08-01')).toBeLessThan(levelOn(s.players.x, 'clay', '2026-01-20'));
  });
  it('gives the same player one name and two compatriots two colours', () => {
    expect(playerKey('Iga Świątek')).toBe('iga-swiatek'); expect(playerKey('Cori Gauff')).toBe('coco-gauff'); expect(playerKey('Zhang Shuai')).toBe(playerKey('Shuai Zhang'));
    expect(playerFace({ id: 'z', name: 'Zheng Qinwen', flag: 'CHN' }).abbr).toBe('ZHE');
    const [a, b] = pairFaces(playerFace({ id: 'a', name: 'A B', flag: 'ITA' }), playerFace({ id: 'c', name: 'C D', flag: 'ITA' })); expect(a.color).not.toBe(b.color);
  });
  it('last-set chances are highest between equals and stay under one', () => {
    expect(setPlan(.5).set).toBeCloseTo(.5, 6); expect(setPlan(.5).decider).toBeGreaterThan(setPlan(.85).decider); expect(setPlan(.5, 5).decider).toBeLessThan(.5);
  });
  it('a fresh copy replaces its draw, adds new ones and never counts a match twice', () => {
    const event = { draw: '2026 T – Singles', season: 2026, name: 'T', date: '2026-01-05', surface: 'clay', indoor: false, level: '250' }, m = (a, b, winner, round, status = 'completed') => ({ round, a, b, flags: ['ESP', 'ITA'], winner, sets: status === 'completed' ? [[6, 4], [6, 4]].map(s => (winner ? [s[1], s[0]] : s)) : [], status });
    const file = pack('atp', [event], drawMatches(event, [m('A B', 'C D', 1, 5)]), '2026-01-06'), data = unpackTour(JSON.parse(JSON.stringify(file)));
    expect(data.matches[0]).toMatchObject({ w: 'c-d', l: 'a-b', sets: [[6, 4], [6, 4]] });
    const next = withDraws(data, { fetchedAt: '2026-01-09T00:00:00Z', events: [{ ...event, list: [m('A B', 'C D', 1, 5), m('C D', 'E F', 0, 6), m('C D', 'G H', null, 7, 'scheduled')] }] });
    expect(next.matches).toHaveLength(2); expect(next.open).toHaveLength(1); expect(next.asOf).toBe('2026-01-09');
    const run = replayTour(next); expect(playerMatches(run.matches, 'c-d')).toHaveLength(2); expect(run.matches[1].p).toBeGreaterThan(.5);
  });
});

describe('published evaluations', () => {
  it('every model beats its reference in each season it had not seen', () => {
    for (const t of tennisEval.tests) expect(t.logLoss).toBeLessThan(t.referenceLogLoss);
    for (const t of footballEval.tests) expect(t.result.logLoss).toBeLessThan(t.result.referenceLogLoss);
    expect(mlbEval.tests).toHaveLength(2);
  });
});

const sums = (...p) => expect(p.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 6);
describe('pages', () => {
  it('football: every league gives matches, trends, table, players and stats', async () => {
    await Promise.all(LEAGUES.map(async ({ id }) => {
      const g = await footballGames(id, NOW), t = await footballTrends(id, null, null, NOW), table = await footballTable(id), stats = await footballStats(id);
      for (const m of g.upcoming) { expect(g.clubs[m.h] && g.clubs[m.a]).toBeTruthy(); if (m.p) sums(m.p.home, m.p.draw, m.p.away); }
      expect(g.results.length).toBeGreaterThan(5); expect(t.clubs[t.home].name).toBeTruthy(); expect(table.rows.length).toBeGreaterThanOrEqual(18); expect(stats.rows.length).toBe(table.rows.length);
      // Football tables balance: goals for equal goals against.
      expect(table.rows.reduce((s, r) => s + r.gf - r.ga, 0)).toBe(0); expect((await footballPlayers(id)).scorers.length).toBeGreaterThan(3);
    }));
    expect((await footballGames('nope', NOW)).league.id).toBe('eng1');
  }, 30000);
  it('mlb: without games says so with trial matchups, and effects are centred on the league', async () => {
    const g = await mlbGames(NOW); expect(g.today).toEqual([]); expect(g.trial).toHaveLength(4);
    const s = await mlbStats(), avg = l => l.reduce((a, b) => a + b, 0) / l.length; expect(Math.abs(avg((s.parks ?? []).map(p => p.effect ?? 0)))).toBeLessThan(.02);
    const t = await mlbTrends(null, null, null, null, NOW); expect(t.evidence.kinds.vs_opponent.repeats).toBe(false);
    expect((await mlbTable()).season).toBe(2026); expect((await mlbPlayers()).bat.length).toBeGreaterThan(100);
  }, 30000);
  it('tennis: both tours, unknown players fall back to the top two', async () => {
    for (const tour of ['atp', 'wta']) {
      const g = await tennisGames(tour, NOW), t = await tennisTrends(tour, { a: 'nobody', b: 'x', surface: 'mud' }, NOW), r = await tennisRanking(tour);
      expect(g.finals).toHaveLength(12); expect(g.next[0].date >= '2026-12-24').toBe(true); expect(t.surface).toBe('hard'); sums(t.estimate.a, t.estimate.b); expect([t.a, t.b]).toEqual(r.rows.slice(0, 2).map(x => x.id));
      expect(t.wins[0] + t.wins[1]).toBe(t.meetings.length); expect(r.rows).toHaveLength(20); expect((await tennisPlayers(tour)).rows.every(x => x.n >= 10)).toBe(true); expect((await tennisStats(tour)).rows).toHaveLength(100);
    }
    expect((await tennisTrends('wta', { best: '5' }, NOW)).bestOf).toBe(3);
  }, 30000);
});
