// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('$env/dynamic/private', () => ({ env: {} }));
vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline'); }));
import { footballEntry, matchOutcomes, sealMatchEditions, tennisEntry } from '../../src/lib/server/match-editions.js';
import { footballSlate } from '../../src/lib/server/football.js';
import { settleFootball, settleTennis } from '../../src/lib/stats/match-settle.js';
import { settledEntries, trackRecord, weekOf } from '../../src/lib/stats/transparency.js';
import { sha256Hex, verifyChain, GENESIS } from '../../src/lib/integrity/seal.js';
import { chooseMatch } from '../../src/lib/server/featured.js';

const NOW = Date.parse('2026-12-25T10:50:00Z'), HOUR = 3600e3;
const p = { model: 'football-goals@1.0.0', result: { home: 0.5, draw: 0.3, away: 0.2 }, over25: 0.51234567, bothScore: 0.5, expected: { home: 1.6, away: 0.9 } };
const match = (h, a, start, extra = {}) => ({ league: { id: 'eng1', name: 'Premier League' }, season: 2026, asOf: '2026-12-21', late: 0, date: '2026-12-26', startsAt: new Date(start).toISOString(), start, end: start, h: { id: h, name: h }, a: { id: a, name: a }, p, ...extra });
const duel = (a, b, start) => ({ tour: { id: 'atp', name: 'ATP' }, asOf: '2026-12-25', event: { draw: '2027 Brisbane International – Singles', name: 'Brisbane', surface: 'hard', date: '2027-01-04' }, round: 3, start, a: { id: a, name: a }, b: { id: b, name: b }, p: 0.4 });

/** The ledger as the database keeps it: append only, one row per edition. */
function ledger() {
  const rows = [];
  const from = table => {
    let filters = [], wanted = null;
    const list = () => rows.filter(r => filters.every(f => f(r)));
    const q = { select: () => q, eq: (k, v) => { filters.push(r => r[k] === v); return q; }, gte: (k, v) => { filters.push(r => r[k] >= v); return q; }, order: () => q, limit: () => { wanted = 'last'; return q; },
      maybeSingle: async () => ({ data: (wanted ? rows.at(-1) : list()[0]) ?? null, error: null }), then: r => r({ data: list(), error: null }),
      insert: row => { if (table === 'prediction_seals') { rows.push({ ...row, seq: rows.length + 1 }); return { select: () => ({ single: async () => ({ data: rows.at(-1), error: null }) }) }; } return Promise.resolve({ error: null }); } };
    return q;
  };
  return { rows, from };
}

describe('sealing football and tennis', () => {
  let db;
  beforeEach(() => { db = ledger(); });
  const slates = (football, tennis = []) => ({ football: async () => football, tennis: async () => tennis });

  it('puts every match of the window in one chained edition per sport, before they start', async () => {
    const r = await sealMatchEditions(db, { now: NOW, slates: slates([match('arsenal', 'chelsea', NOW + 25 * HOUR), match('everton', 'fulham', NOW + 28 * HOUR)], [duel('x', 'y', NOW + 200 * HOUR)]) });
    expect(r).toEqual({ football: { sealed: 2, reason: null }, tennis: { sealed: 1, reason: null } });
    expect(db.rows.map(x => x.edition_key)).toEqual(['football:match_result:2026-12-25', 'tennis:match_winner:2026-12-25']);
    expect(db.rows[0]).toMatchObject({ first_event_at: '2026-12-26T11:50:00.000Z', reveal_after: '2026-12-26T14:50:00.000Z', entry_count: 2 });
    expect(db.rows[0].hash).toBe(await sha256Hex(db.rows[0].payload_text));
    expect((await verifyChain(db.rows.map(x => ({ seq: x.seq, hash: x.hash, prevHash: x.prev_hash, text: x.payload_text })), { startPrev: GENESIS })).ok).toBe(true);
  });
  it('asks only for matches well ahead of their published time', async () => {
    const football = vi.fn(async () => []);
    await sealMatchEditions(db, { now: NOW, slates: { football, tennis: async () => [] } });
    expect((football.mock.calls[0][0] - NOW) / HOUR).toBeGreaterThanOrEqual(20);
    expect(db.rows).toHaveLength(0);
  });
  it('never seals the same match twice, on the same day or the next', async () => {
    const one = match('arsenal', 'chelsea', NOW + 40 * HOUR), two = match('everton', 'fulham', NOW + 45 * HOUR);
    await sealMatchEditions(db, { now: NOW, slates: slates([one]) });
    expect((await sealMatchEditions(db, { now: NOW + 7 * HOUR, slates: slates([one]) })).football).toEqual({ sealed: 0, reason: 'already_sealed' });
    expect((await sealMatchEditions(db, { now: NOW + 24 * HOUR, slates: slates([one, two]) })).football.sealed).toBe(1);
    expect(db.rows.map(r => JSON.parse(r.payload_text).entries.map(e => e.home.id))).toEqual([['arsenal'], ['everton']]);
  });
  it('leaves out a league whose results are behind, and one sport failing does not stop the other', async () => {
    const r = await sealMatchEditions(db, { now: NOW, slates: { football: async () => [match('a', 'b', NOW + 30 * HOUR, { late: 9 })], tennis: async () => { throw new Error('x'); } } });
    expect(r).toEqual({ football: { sealed: 0, reason: 'no_matches' }, tennis: { sealed: 0, reason: 'unavailable' } });
    expect(db.rows).toHaveLength(0);
  });
  it('picks the likeliest result and keeps every probability', () => {
    expect(footballEntry(match('a', 'b', NOW))).toMatchObject({ id: 'eng1:2026:a:b', pick: 'home', model: { p: 0.5 }, probabilities: { home: 0.5, draw: 0.3, away: 0.2, over25: 0.5123 } });
    expect(tennisEntry(duel('x', 'y', NOW))).toMatchObject({ pick: 'y', model: { p: 0.6 }, probabilities: { a: 0.4, b: 0.6 } });
  });
  it('reads the real calendar: Boxing Day matches with their kick-off in UTC', async () => {
    const slate = await footballSlate(NOW, NOW + 50 * HOUR, NOW);
    expect(slate.length).toBeGreaterThan(5);
    expect(slate.every(m => m.start >= NOW && m.start < NOW + 50 * HOUR && Math.abs(Object.values(m.p.result).reduce((s, x) => s + x, 0) - 1) < 1e-9)).toBe(true);
    expect(chooseMatch(slate).league.id).toBe('eng1');
  });
});

describe('settling them', () => {
  const entry = footballEntry(match('a', 'b', NOW)), tennis = tennisEntry(duel('x', 'y', NOW));
  it('football: hit, miss and pending, next to «always the home side»', () => {
    expect(settleFootball(entry, [2, 0])).toEqual({ status: 'hit', actual: 'home', reference: 'hit' });
    expect(settleFootball(entry, [1, 1])).toEqual({ status: 'miss', actual: 'draw', reference: 'miss' });
    expect(settleFootball(entry, undefined).status).toBe('pending');
  });
  it('tennis: a walkover or a replaced player is void, a retirement counts', () => {
    const draw = (matches, over = false) => settleTennis(tennis, { matches, over }).status;
    expect(draw([{ round: 3, winner: 'y', loser: 'x', status: 'retired' }])).toBe('hit');
    expect(draw([{ round: 3, winner: 'x', loser: 'y', status: 'completed' }])).toBe('miss');
    expect(draw([{ round: 3, winner: 'x', loser: 'y', status: 'walkover' }])).toBe('void');
    expect(draw([{ round: 3, winner: 'x', loser: 'z', status: 'completed' }])).toBe('void');
    expect(draw([{ round: 3, winner: 'q', loser: 'z', status: 'completed' }])).toBe('pending');
    expect(draw([], true)).toBe('void');
  });
  it('reaches the public record by sport and week, with its reference', async () => {
    const db = ledger();
    await sealMatchEditions(db, { now: NOW, slates: { football: async () => [match('a', 'b', NOW + 30 * HOUR), match('c', 'd', NOW + 30 * HOUR)], tennis: async () => [] } });
    const doc = JSON.parse(db.rows[0].payload_text), matchFor = await matchOutcomes([doc], { scores: async () => new Map([['a|b', [1, 0]], ['c|d', [0, 1]]]) });
    const record = trackRecord(settledEntries({ seq: 1, hash: db.rows[0].hash, text: db.rows[0].payload_text }, () => null, matchFor));
    expect(record.bySport).toEqual([expect.objectContaining({ key: 'football', hit: 1, miss: 1, hitRate: 0.5, reference: { n: 2, hitRate: 0.5 } })]);
    expect(record.byWeek).toEqual([expect.objectContaining({ week: '2026-12-21', sport: 'football', decided: 2 })]);
  });
  it('weeks start on Monday', () => { expect(['2026-12-21', '2026-12-27', '2026-12-28'].map(weekOf)).toEqual(['2026-12-21', '2026-12-21', '2026-12-28']); });
});
