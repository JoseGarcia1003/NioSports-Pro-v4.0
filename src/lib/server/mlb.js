// Baseball pages from the stored Retrosheet games and the runs model.
import { MLB_TEAMS, clubByAbbr } from '$lib/sports/mlb/teams.js';
import { unpackMlb, standings, divisions, clubGames, mlbMatchup } from '$lib/sports/mlb/board.js';
import { predictMlb, overProbability, mlbWeights } from '$lib/models/mlb-runs.js';
import { brief } from '$lib/sports/trend-record.js';
import { provenance } from '$lib/sports/core/contracts.js';
import evidence from '$lib/sports/mlb/trend-evidence.json';
import evaluation from '$lib/models/evaluations/mlb-runs-1.0.0.json';
import { freshCopy } from './sport-cache.js';

const rosters = import.meta.glob('./sports-data/mlb/players/*.json', { import: 'default' });
let ready = null;
const base = () => (ready ??= Promise.all([import('./sports-data/mlb/games.json'), import('./sports-data/mlb/model.json'), import('./sports-data/mlb/leaders.json')])
  .then(([games, model, leaders]) => { const data = unpackMlb(games.default); return { data, model: model.default, leaders: leaders.default, season: data.games.at(-1).season }; }).then(b => ({ ...b, usual: usual(b) }))
  .catch(e => { ready = null; throw e; }));
const roster = id => rosters[`./sports-data/mlb/players/${id}.json`]();

const TEAMS = Object.fromEntries(Object.entries(MLB_TEAMS).map(([id, t]) => [id, { id, ...t }]));
const frame = b => ({ teams: TEAMS, asOf: b.data.asOf, season: b.season });
/** Park where a club played most of its home games this season. */
const parkOf = (b, id) => { const n = new Map(); for (const g of b.data.games) if (g.h === id && g.season === b.season) n.set(g.park, (n.get(g.park) ?? 0) + 1); return [...n].sort((a, c) => c[1] - a[1])[0][0]; };
const REASONS = ['batting', 'starter', 'bullpen', 'park'], NOBODY = '-';
/** What each input adds on average among today's clubs, regular starters and parks. */
function usual(b) {
  const ids = Object.keys(MLB_TEAMS), weights = (game, i) => mlbWeights(b.model.state, { teams: [NOBODY, NOBODY], starters: [], park: NOBODY, ...game }, 0, b.model.coefficients)[i], avg = l => l.reduce((s, x) => s + x, 0) / l.length;
  return [avg(ids.map(id => weights({ teams: [id, NOBODY] }, 0))), avg(b.leaders.arm.map(p => weights({ starters: [null, p.id] }, 1))), avg(ids.map(id => weights({ teams: [NOBODY, id] }, 2))), avg(ids.map(id => weights({ park: parkOf(b, id) }, 3)))];
}
/** Runs each input adds or takes away against that average, as a ratio. */
const reasonsOf = (b, game, side = 0) => Object.fromEntries(mlbWeights(b.model.state, game, side, b.model.coefficients).map((w, i) => [REASONS[i], Math.exp(w - b.usual[i]) - 1]));
/** Starters of a club, the ones with most starts first. */
const starters = (b, id) => b.leaders.arm.filter(p => p.team === id).sort((a, c) => c.starts - a.starts).map(p => ({ id: p.id, name: p.name, throws: p.throws, starts: p.starts }));

function estimate(b, visitor, home, arms) {
  const game = { teams: [visitor, home], starters: arms, park: parkOf(b, home) }, p = predictMlb(b.model.state, game, b.model.coefficients);
  // Line closest to an even chance, to give the total a useful cut.
  const lines = [6.5, 7.5, 8.5, 9.5, 10.5, 11.5, 12.5], line = lines.reduce((x, y) => (Math.abs(overProbability(p.total, y) - .5) < Math.abs(overProbability(p.total, x) - .5) ? y : x));
  return { homeWin: p.homeWin, runs: [p.expected.visitor, p.expected.home], line, over: overProbability(p.total, line), park: b.data.parks[game.park], reasons: [0, 1].map(s => reasonsOf(b, game, s)) };
}

export async function mlbGames(now = Date.now()) {
  const b = await base(), rows = standings(b.data, b.season), day = t => new Date(t).toISOString().slice(0, 10);
  const calendar = (await Promise.all([0, 1].map(d => freshCopy(`sched:mlb:${day(now + d * 86400e3)}`, { now })))).flatMap(c => c?.events ?? []);
  const today = calendar.flatMap(e => { const v = clubByAbbr(e.away.id, e.away.name), h = clubByAbbr(e.home.id, e.home.name); return v && h ? [{ v, h, startsAt: e.startsAt, status: e.status, score: e.score?.home != null ? [e.score.away, e.score.home] : null, p: estimate(b, v, h, [undefined, undefined]) }] : []; });
  // Between seasons: what the model would expect among the eight best records.
  const best = rows.slice(0, 8).map(r => r.id), ace = id => starters(b, id)[0]?.id, trial = today.length ? [] : [0, 1, 2, 3].map(i => ({ v: best[7 - i], h: best[i], p: estimate(b, best[7 - i], best[i], [ace(best[7 - i]), ace(best[i])]) }));
  const last = b.data.games.at(-1).date, results = b.data.games.filter(g => g.date === last).map(g => ({ v: g.v, h: g.h, date: g.date, score: [g.rv, g.rh], innings: g.innings }));
  return { ...frame(b), today, trial, results, records: Object.fromEntries(rows.map(r => [r.id, [r.w, r.l]])) };
}

export async function mlbTrends(visitorId, homeId, visitorArm, homeArm, now = Date.now()) {
  const b = await base(), rows = standings(b.data, b.season);
  const [visitor, home] = MLB_TEAMS[visitorId] && MLB_TEAMS[homeId] && visitorId !== homeId ? [visitorId, homeId] : [rows[1].id, rows[0].id];
  const arms = { [visitor]: starters(b, visitor), [home]: starters(b, home) }, choose = (id, wanted) => (arms[id].find(p => p.id === wanted) ?? arms[id][0])?.id ?? null;
  const chosen = [choose(visitor, visitorArm), choose(home, homeArm)], [a, c] = await Promise.all([roster(visitor), roster(home)]);
  const view = brief(mlbMatchup({ data: b.data, visitor, home, rosters: { [visitor]: a, [home]: c }, starters: chosen, evidence, meta: { asOf: b.data.asOf, provenance: provenance('Retrosheet', now) } }));
  // The page lists the clearest gaps of each search, not the hundreds compared.
  const gap = t => Math.abs(t.value - t.baseline.value) / Math.sqrt(1 / t.sample.n), pick = l => ['bases', 'hits', 'strikeouts'].flatMap(m => l.filter(t => t.metric === m).sort((x, y) => gap(y) - gap(x)).slice(0, 5));
  const batters = view.batters.map(x => ({ ...x, vsTeam: pick(x.vsTeam), vsHand: pick(x.vsHand), compared: x.vsTeam.length + x.vsHand.length, vsStarter: x.vsStarter.slice(0, 8) }));
  const row = id => { const r = rows.find(t => t.id === id); return { w: r.w, l: r.l, last10: r.last10, runs: r.rf / (r.w + r.l), against: r.ra / (r.w + r.l) }; };
  const recent = id => clubGames(b.data, id).slice(-5).map(g => g.won);
  return { ...frame(b), ...view, batters, starters: arms, chosen, estimate: estimate(b, visitor, home, chosen), rows: { [visitor]: row(visitor), [home]: row(home) }, recent: { [visitor]: recent(visitor), [home]: recent(home) }, evidence, league: b.model.state.league.runs };
}

export async function mlbTable(wanted) {
  const b = await base(), seasons = [...new Set(b.data.games.map(g => g.season))].sort((x, y) => y - x), shown = seasons.includes(wanted) ? wanted : seasons[0];
  return { ...frame(b), seasons, shown, divisions: divisions(standings(b.data, shown)) };
}

export async function mlbStats() {
  const b = await base(), rows = standings(b.data, b.season);
  const teams = rows.map(r => { const n = r.w + r.l, e = reasonsOf(b, { teams: [r.id, NOBODY], starters: [], park: NOBODY }), pen = reasonsOf(b, { teams: [NOBODY, r.id], starters: [], park: NOBODY });
    return { id: r.id, runs: r.rf / n, against: r.ra / n, diff: r.diff, batting: e.batting, bullpen: pen.bullpen, left: r.left, home: r.home, away: r.away, over: clubGames(b.data, r.id).filter(g => g.season === b.season && g.total > 8.5).length / n }; });
  const parks = Object.keys(MLB_TEAMS).map(id => { const park = parkOf(b, id), games = b.data.games.filter(g => g.park === park); return { id, name: b.data.parks[park], effect: reasonsOf(b, { teams: [NOBODY, NOBODY], starters: [], park }).park, runs: games.reduce((s, g) => s + g.rv + g.rh, 0) / games.length, games: games.length }; }).sort((x, y) => y.effect - x.effect);
  return { ...frame(b), rows: teams, parks, evaluation, evidence };
}

export async function mlbPlayers() {
  const b = await base(), l = b.leaders;
  return { ...frame(b), minPa: l.minPa, minStarts: l.minStarts,
    bat: l.bat.map(p => ({ ...p, avg: p.h / p.ab, slg: p.tb / p.ab, bbp: p.bb / p.pa, kp: p.k / p.pa, tbg: p.tb / p.games })).sort((x, y) => y.tb - x.tb),
    arm: l.arm.map(p => ({ ...p, era: (27 * p.er) / p.outs, whip: (3 * (p.h + p.bb)) / p.outs, k9: (27 * p.k) / p.outs, bb9: (27 * p.bb) / p.outs, innings: p.outs / 3, kStart: p.k / p.starts })).sort((x, y) => x.era - y.era) };
}
