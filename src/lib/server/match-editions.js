// Seals the football and tennis forecasts the pages already show, before the
// matches start, in the same public chain as the NBA signals (seals.js). Every
// match with an estimate goes in: choosing which ones to publish would make the
// hit rate worthless. Each match is sealed once, however often the job runs.
import { appendSeal, anchorSeal } from './seals.js';
import { footballSlate, footballScores } from './football.js';
import { tennisSlate, tennisDraw } from './tennis.js';
import { clearSportCache } from './sport-cache.js';
import { settleFootball, settleTennis } from '$lib/stats/match-settle.js';

const HOUR = 3600e3;
// The calendar can be a day out when a league moves a match, so the seal goes
// well ahead of the published time. The window is wider than a day: a run that
// fails is covered by the next one.
const LEAD = 20 * HOUR, UNTIL = 50 * HOUR, MAX_LATE = 3, LOOK_BACK_DAYS = 30;
const iso = t => new Date(t).toISOString();
const round = v => Math.round(v * 1e4) / 1e4;

export const footballEntryId = m => `${m.league.id}:${m.season}:${m.h.id}:${m.a.id}`;
export const tennisEntryId = m => `${m.tour.id}:${m.event.draw}:${m.round}:${[m.a.id, m.b.id].sort().join(':')}`;

export function footballEntry(m) {
  const { home, draw, away } = m.p.result, [pick, p] = Object.entries({ home, draw, away }).reduce((x, y) => (y[1] > x[1] ? y : x));
  return { id: footballEntryId(m), league: m.league, season: m.season, home: m.h, away: m.a, date: m.date, startsAt: m.startsAt, name: `${m.h.name} - ${m.a.name}`, pick, model: { model: m.p.model, p: round(p) },
    probabilities: { home: round(home), draw: round(draw), away: round(away), over25: round(m.p.over25), bothScore: round(m.p.bothScore) }, expectedGoals: [round(m.p.expected.home), round(m.p.expected.away)] };
}
export function tennisEntry(m) {
  const first = m.p >= 0.5;
  return { id: tennisEntryId(m), tour: m.tour, event: m.event, round: m.round, a: m.a, b: m.b, name: `${m.a.name} - ${m.b.name}`, pick: first ? m.a.id : m.b.id, model: { model: 'tennis-elo@1.0.0', p: round(first ? m.p : 1 - m.p) }, probabilities: { a: round(m.p), b: round(1 - m.p) } };
}

/** Ids already sealed for a sport in the last weeks. */
async function sealedIds(db, sport, now) {
  const { data, error } = await db.from('prediction_seals').select('payload_text').eq('sport', sport).gte('day', iso(now - LOOK_BACK_DAYS * 24 * HOUR).slice(0, 10));
  if (error) throw new Error('seal_read_failed');
  return new Set((data ?? []).flatMap(r => JSON.parse(r.payload_text).entries.map(e => e.id)));
}

async function sealSport(db, now, { sport, market, version, matches, entry, asOf }) {
  if (!matches.length) return { sealed: 0, reason: 'no_matches' };
  const known = await sealedIds(db, sport, now), fresh = matches.map(m => ({ m, e: entry(m) })).filter(x => !known.has(x.e.id));
  if (!fresh.length) return { sealed: 0, reason: 'already_sealed' };
  const day = iso(now).slice(0, 10), [id, v] = version.split('@');
  const { row, created } = await appendSeal(db, { editionKey: `${sport}:${market}:${day}`, sport, market, day, firstEventAt: iso(Math.min(...fresh.map(x => x.m.start))), revealAfter: iso(Math.max(...fresh.map(x => x.m.end ?? x.m.start))),
    model: { id, version: v }, dataAsOf: { resultsThrough: asOf(fresh.map(x => x.m)) }, entries: fresh.map(x => x.e) }, { now: () => new Date(now) });
  if (!created) return { sealed: 0, reason: 'already_sealed' };
  await anchorSeal(db, row.hash, { timeoutMs: 3000 }).catch(() => null); // the daily job retries missing anchors
  return { sealed: fresh.length, reason: null };
}
const oldest = list => list.reduce((d, m) => (m.asOf < d ? m.asOf : d), list[0].asOf);

/** @returns {Promise<{ football: object, tennis: object }>} never throws: one sport failing does not stop the other */
export async function sealMatchEditions(db, { now = Date.now(), slates = { football: footballSlate, tennis: tennisSlate } } = {}) {
  clearSportCache(); // the job has just stored newer results
  const run = async job => { try { return await job(); } catch (e) { console.error('[match-editions]', e?.message); return { sealed: 0, reason: 'unavailable' }; } };
  // One after the other: the chain accepts one writer at a time.
  const football = await run(async () => sealSport(db, now, { sport: 'football', market: 'match_result', version: 'football-goals@1.0.0', entry: footballEntry, asOf: oldest,
    matches: (await slates.football(now + LEAD, now + UNTIL, now)).filter(m => m.late <= MAX_LATE) }));
  const tennis = await run(async () => sealSport(db, now, { sport: 'tennis', market: 'match_winner', version: 'tennis-elo@1.0.0', entry: tennisEntry, asOf: oldest, matches: await slates.tennis(now + HOUR) }));
  return { football, tennis };
}

/** Outcome of every football and tennis entry of the given sealed documents: (doc, entry) → result. */
export async function matchOutcomes(docs, { scores = footballScores, draw = tennisDraw } = {}) {
  const results = new Map(), key = (doc, e) => (doc.sport === 'football' ? `${e.league.id}|${e.season}` : `${e.tour.id}|${e.event.draw}`);
  for (const doc of docs) if (doc.sport === 'football' || doc.sport === 'tennis') for (const e of doc.entries) {
    const k = key(doc, e);
    if (!results.has(k)) results.set(k, await (doc.sport === 'football' ? scores(e.league.id, e.season) : draw(e.tour.id, e.event.draw)));
  }
  return (doc, e) => (doc.sport === 'football' ? settleFootball(e, results.get(key(doc, e)).get(`${e.home.id}|${e.away.id}`)) : settleTennis(e, results.get(key(doc, e))));
}
