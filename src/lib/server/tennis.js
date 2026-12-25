// Tennis pages: the stored draws of each tour, brought up to date with the copy
// the daily job keeps, and the views built from them.
import { TOURS, unpackTour, withDraws, replayTour, playerMatches, rates, bestOf } from '$lib/sports/tennis/tour.js';
import { playerFace } from '$lib/sports/tennis/players.js';
import { lastYear, tennisDuel } from '$lib/sports/tennis/board.js';
import { SURFACES, levelOn, winChance } from '$lib/models/tennis-elo.js';
import { pageUrl } from '$lib/sports/core/wikipedia-api.js';
import { provenance } from '$lib/sports/core/contracts.js';
import { brief } from '$lib/sports/trend-record.js';
import evidence from '$lib/sports/tennis/trend-evidence.json';
import evaluation from '$lib/models/evaluations/tennis-elo-1.0.0.json';
import { freshCopy } from './sport-cache.js';

const files = import.meta.glob('./sports-data/tennis/*.json', { import: 'default' });
export const TENNIS_KEY = tour => `tennis:season:${tour}`;
/** The draws shipped with the site, without the daily copy. */
export const storedTour = async id => unpackTour(await files[`./sports-data/tennis/${id}.json`]());
const ready = new Map(), MIN_ACTIVE = 10;

async function tour(asked) {
  const id = TOURS.some(t => t.id === asked) ? asked : 'atp', fresh = await freshCopy(TENNIS_KEY(id)), stamp = fresh?.fetchedAt ?? 'shipped';
  if (ready.get(id)?.stamp === stamp) return ready.get(id);
  const file = await files[`./sports-data/tennis/${id}.json`](), data = withDraws(unpackTour(file), fresh), run = replayTour(data);
  // Who counts today: ten matches or more in the last twelve months.
  const year = new Map(); for (const m of lastYear(run.matches, data.asOf)) if (m.status !== 'walkover') for (const p of [m.w, m.l]) year.set(p, (year.get(p) ?? 0) + 1);
  const active = [...year].filter(([, n]) => n >= MIN_ACTIVE).map(([p]) => p), level = (p, s) => levelOn(run.state.players[p], s, data.asOf);
  const overall = p => SURFACES.reduce((s, x) => s + level(p, x) * { hard: .6, clay: .3, grass: .1 }[x], 0); // share of the calendar on each surface
  const built = { stamp, id, name: TOURS.find(t => t.id === id).name, data, ...run, ranking: newer(fresh?.ranking, file.ranking), calendar: fresh?.calendar?.length ? fresh.calendar : file.calendar ?? [], levels: active.map(p => ({ id: p, all: overall(p), ...Object.fromEntries(SURFACES.map(s => [s, level(p, s)])) })).sort((x, y) => y.all - x.all) };
  ready.set(id, built);
  return built;
}
const newer = (a, b) => (a?.rows?.length && a.asOf >= b.asOf ? a : b);
const frame = (t, ids) => ({ tour: { id: t.id, name: t.name }, tours: TOURS, asOf: t.data.asOf, lastEvent: t.matches.at(-1).date, page: pageUrl(`${t.data.asOf.slice(0, 4)} ${t.name} Tour`), faces: Object.fromEntries([...new Set(ids)].map(id => [id, playerFace(t.data.players[id])])) });
const eventOf = (t, draw) => { const e = t.data.events.get(draw); return { name: e.name, level: e.level, surface: e.surface, indoor: e.indoor }; };

export async function tennisGames(asked, now = Date.now()) {
  const t = await tour(asked), today = new Date(now).toISOString().slice(0, 10), asOf = t.data.asOf;
  const chance = (a, b, surface, best) => winChance(t.state, { a, b, surface, bestOf: best, date: asOf });
  const open = (t.data.open ?? []).filter(m => m.w !== m.l).map(m => { const e = t.data.events.get(m.event), best = bestOf(t.id, e); return { a: m.w, b: m.l, round: m.round, event: eventOf(t, m.event), best, p: t.state.players[m.w] && t.state.players[m.l] ? chance(m.w, m.l, e.surface, best) : null }; }).slice(-32);
  const next = t.calendar.filter(e => e.date >= today).slice(0, 12), surface = open[0]?.event.surface ?? next[0]?.surface ?? 'hard', top = t.ranking.rows.slice(0, 2).map(r => r.id);
  // What the model said before each of the latest finals.
  const finals = t.matches.filter(m => m.round === 7 && m.status !== 'walkover').slice(-12).reverse().map(m => ({ a: m.w, b: m.l, p: m.p, sets: m.sets, status: m.status, date: m.date, event: eventOf(t, m.event) }));
  return { ...frame(t, [...open, ...finals].flatMap(m => [m.a, m.b]).concat(top)), open, next, finals, lead: open.length ? null : { a: top[0], b: top[1], surface, p: chance(top[0], top[1], surface, 3), points: t.ranking.rows.slice(0, 2).map(r => r.points) } };
}

export async function tennisTrends(asked, query = {}, now = Date.now()) {
  const t = await tour(asked), known = id => t.data.players[id] && t.state.players[id], ranked = t.ranking.rows.map(r => r.id), rank = id => t.ranking.rows.find(r => r.id === id)?.rank ?? null;
  const [a, b] = known(query.a) && known(query.b) && query.a !== query.b ? [query.a, query.b] : ranked, surface = SURFACES.includes(query.surface) ? query.surface : t.data.open?.length ? t.data.events.get(t.data.open[0].event).surface : t.calendar.find(e => e.date >= new Date(now).toISOString().slice(0, 10))?.surface ?? 'hard';
  const view = brief(tennisDuel({ data: t.data, state: t.state, matches: t.matches, a, b, surface: surface === 'carpet' ? 'hard' : surface, bestOf: t.id === 'atp' && String(query.best) === '5' ? 5 : 3, evidence, meta: { asOf: t.data.asOf, provenance: provenance('Wikipedia', now) } }));
  const names = new Map(t.data.players ? Object.values(t.data.players).map(p => [p.id, p.name]) : []);
  // Rivalries to open: the best twelve against each other, by number of meetings.
  const leaders = ranked.slice(0, 12), pairs = leaders.flatMap((x, i) => leaders.slice(i + 1).map(y => ({ a: x, b: y, n: 0 })));
  for (const m of t.matches) { const p = m.status !== 'walkover' && pairs.find(q => (q.a === m.w && q.b === m.l) || (q.a === m.l && q.b === m.w)); if (p) p.n++; }
  const rivalries = pairs.sort((x, y) => y.n - x.n).slice(0, 10);
  const options = [...new Set([...ranked, ...t.levels.map(l => l.id), a, b])].map(id => ({ id, name: names.get(id) })).sort((x, y) => x.name.localeCompare(y.name));
  return { ...frame(t, [a, b, ...rivalries.flatMap(r => [r.a, r.b])]), ...view, ranks: { [a]: rank(a), [b]: rank(b) }, rivalries, options, events: Object.fromEntries(view.meetings.map(m => [m.event, eventOf(t, m.event).name])), since: t.matches[0].date.slice(0, 4), evidence };
}

export async function tennisPlayers(asked) {
  const t = await tour(asked), rank = new Map(t.ranking.rows.map(r => [r.id, r.rank]));
  const rows = t.levels.map(l => { const r = rates(lastYear(playerMatches(t.matches, l.id), t.data.asOf)); return { id: l.id, level: l.all, rank: rank.get(l.id) ?? null, n: r.n, won: r.won, win: r.win, sets: r.sets, titles: r.titles, hard: r.on.hard, clay: r.on.clay, grass: r.on.grass }; }).sort((x, y) => y.titles - x.titles || y.level - x.level);
  return { ...frame(t, rows.map(r => r.id)), rows, min: MIN_ACTIVE };
}
export async function tennisStats(asked) {
  const t = await tour(asked);
  const rows = t.levels.slice(0, 100).map(l => { const r = rates(lastYear(playerMatches(t.matches, l.id), t.data.asOf, 2)); return { ...l, decider: r.decider, tiebreak: r.tiebreak, comeback: r.comeback, games: r.games }; });
  return { ...frame(t, rows.map(r => r.id)), rows, evaluation: { ...evaluation, own: evaluation.byTour.find(x => x.tour === t.id) }, evidence };
}
export async function tennisRanking(asked) {
  const t = await tour(asked), place = new Map(t.levels.map((l, i) => [l.id, i + 1])), year = new Date(Date.parse(t.data.asOf)).getUTCFullYear();
  const rows = t.ranking.rows.map(r => { const s = t.data.players[r.id] ? rates(playerMatches(t.matches, r.id).filter(g => g.season === year)) : null; return { ...r, model: place.get(r.id) ?? null, won: s?.won ?? 0, lost: s ? s.n - s.won : 0, titles: s?.titles ?? 0 }; });
  return { ...frame(t, rows.filter(r => t.data.players[r.id]).map(r => r.id).concat(t.levels.slice(0, 50).map(l => l.id))), rankedAt: t.ranking.asOf, year, rows, model: t.levels.slice(0, 50) };
}

// The sources give the Monday of each event, not the time of each match; some
// begin on Sunday morning in Oceania. No first match starts before this.
const EARLIEST = 26 * 3600e3;
/** First-round matches of the draws already made whose event cannot have started yet. */
export async function tennisSlate(from) {
  const out = [];
  for (const { id } of TOURS) {
    const t = await tour(id), started = new Set(t.matches.map(m => m.event));
    for (const m of t.data.open ?? []) {
      const e = t.data.events.get(m.event), start = Date.parse(e.date) - EARLIEST;
      if (m.w === m.l || started.has(m.event) || start < from || !t.state.players[m.w] || !t.state.players[m.l]) continue;
      const name = p => t.data.players[p].name;
      out.push({ tour: { id, name: t.name }, asOf: t.data.asOf, event: { draw: m.event, name: e.name, surface: e.surface, date: e.date }, round: m.round, start, a: { id: m.w, name: name(m.w) }, b: { id: m.l, name: name(m.l) },
        p: winChance(t.state, { a: m.w, b: m.l, surface: e.surface, bestOf: bestOf(id, e), date: t.data.asOf }) });
    }
  }
  return out.sort((x, y) => x.start - y.start || x.event.draw.localeCompare(y.event.draw) || x.a.id.localeCompare(y.a.id));
}
/** Played matches of one draw, and whether the whole draw is over. */
export async function tennisDraw(id, draw) {
  if (!TOURS.some(t => t.id === id)) return { matches: [], over: false };
  const matches = (await tour(id)).matches.filter(m => m.event === draw);
  return { matches: matches.map(m => ({ round: m.round, winner: m.w, loser: m.l, status: m.status })), over: matches.some(m => m.round === 7) };
}
