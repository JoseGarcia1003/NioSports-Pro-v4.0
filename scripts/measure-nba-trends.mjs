#!/usr/bin/env node
// Measures whether each kind of NBA trend repeats: what was seen first is
// compared with what the same player or team did afterwards.
//   node scripts/measure-nba-trends.mjs rows.csv [results.json] [--write]
// rows.csv: game,player,date(YYMMDD),team,opp,home,min,pts,reb,ast,fg3m,... from
// public.nba_player_games. results.json (optional): rows of public.nba_results.
import { readFileSync, writeFileSync } from 'node:fs';
import { register } from 'node:module';
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, n) { return n(s.startsWith('$lib/') ? new URL(s.replace('$lib/', ${JSON.stringify(new URL('../src/lib/', import.meta.url).href)}), 'file:').href : s, c); }`));
const { mean } = await import('../src/lib/trends/contract.js');
const { prepare, compare, absences, keyPlayers, TREND_STATS } = await import('../src/lib/nba/trends.js');

const [file, ...rest] = process.argv.slice(2);
if (!file) { console.error('usage: measure-nba-trends.mjs rows.csv [results.json] [--write]'); process.exit(2); }
const resultsFile = rest.find(a => a.endsWith('.json'));
const lines = readFileSync(file, 'utf8').trim().split(/\r?\n/).slice(1).map(l => l.split(','));
const iso = d => `20${d.slice(0, 2)}-${d.slice(2, 4)}-${d.slice(4)}`;
const seasonOf = d => { const y = Number(d.slice(0, 4)) - (d.slice(5) < '08-01' ? 1 : 0); return `${y}-${String((y + 1) % 100).padStart(2, '0')}`; };
const group = (list, key) => { const m = new Map(); for (const x of list) (m.get(key(x)) || m.set(key(x), []).get(key(x))).push(x); return m; };
const rows = lines.map(([game, player, d, team, opp, home, min, pts, reb, ast, fg3m]) => ({ game, player: Number(player), date: iso(d), team, opp, home: home === '1', min: Number(min), pts: Number(pts), reb: Number(reb), ast: Number(ast), fg3m: Number(fg3m) }));
const players = [...group(rows.filter(r => r.min > 0), r => r.player)].map(([id, list]) => {
  list.sort((a, b) => b.date.localeCompare(a.date));
  return { player_id: id, player_name: String(id), team: list[0].team, games: list.map(r => [r.game, r.date, r.team, r.opp, r.home, r.min, r.pts, r.reb, r.ast, r.fg3m, seasonOf(r.date)]) };
});
const teams = [...group(rows, r => r.team)].map(([team, list]) => ({ team, games: [...group(list, r => r.game).values()].map(g => [g[0].game, g[0].date, g[0].opp, g[0].home, g.reduce((s, r) => s + r.pts, 0), g.reduce((s, r) => s + r.min, 0), seasonOf(g[0].date)]) }));
const results = resultsFile ? JSON.parse(readFileSync(resultsFile, 'utf8')) : [];
const data = prepare({ players, teams, results });
const seasons = [...new Set(rows.map(r => seasonOf(r.date)))].sort(), now = seasons.at(-1), past = seasons.at(-2);

// Seeded resampling of whole players or teams: games of one subject are not independent.
let seed = 20261224;
const random = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const MIN_KEPT = 0.25;
/** Share of the first gap that was still there later, with a 95 % interval. */
function kept(pairs) {
  const sums = [...group(pairs, p => p.cluster).values()].map(l => [l.reduce((s, p) => s + p.n * p.first * p.later, 0), l.reduce((s, p) => s + p.n * p.first ** 2, 0)]);
  const ratio = l => l.reduce((s, x) => s + x[0], 0) / l.reduce((s, x) => s + x[1], 0);
  const boot = Array.from({ length: 2000 }, () => ratio(sums.map(() => sums[Math.floor(random() * sums.length)]))).sort((a, b) => a - b);
  const share = ratio(sums), low = boot[49], high = boot[1949], n = pairs.reduce((s, p) => s + p.n * p.nFirst, 0) / pairs.reduce((s, p) => s + p.n, 0);
  // "Repeats" asks for more than being measurable: a quarter of the gap must stay.
  return { pairs: pairs.length, subjects: sums.length, share, interval: [low, high], repeats: low > 0 && share >= MIN_KEPT, k: low > 0 ? Math.max(0, (n * (1 - share)) / share) : null };
}
const standard = (g, key, sd) => g[key] / sd[key];
const sd = Object.fromEntries(Object.values(TREND_STATS).map(k => { const res = data.players.flatMap(p => [...group(p.games, g => g.season).values()].filter(l => l.length >= 20).flatMap(l => { const m = mean(l.map(g => g[k])); return l.map(g => g[k] - m); })); return [k, Math.sqrt(mean(res.map(x => x * x)))]; }));

// 1. Player against a rival: last season's meetings, then this season's.
const vs = [], notable = [], rest1 = [];
for (const p of data.players) for (const opp of new Set(p.games.map(g => g.opponent))) {
  const seen = p.games.filter(g => g.opponent === opp), other = p.games.filter(g => g.opponent !== opp);
  if (mean(p.games.map(g => g.minutes)) < 15) continue;
  for (const [metric, key] of Object.entries(TREND_STATS)) {
    const a = compare(seen.filter(g => g.season === past), other, g => standard(g, key, sd)), b = compare(seen.filter(g => g.season === now), other, g => standard(g, key, sd));
    if (!a || !b || a.n < 3) continue;
    vs.push({ cluster: p.id, metric, first: a.gap, later: b.gap, n: b.n, nFirst: a.n });
    if (metric === 'points') (a.gap * sd.pts >= 5 ? notable : rest1).push({ first: a.gap * sd.pts, later: b.gap * sd.pts, n: b.n, over: b.used.filter(g => standard(g, key, sd) > b.reference).length });
  }
}
const follow = l => { const n = l.reduce((s, x) => s + x.n, 0); return { cases: l.length, games: n, firstGap: mean(l.map(x => x.first)), laterGap: l.reduce((s, x) => s + x.later * x.n, 0) / n, aboveOwnAverage: l.reduce((s, x) => s + x.over, 0) / n }; };

// 2. Team against a rival, beyond what each team's level explains.
const h2h = [];
for (const [team, games] of data.teams) for (const opp of new Set(games.map(g => g.opponent))) {
  const m = g => g.fair, other = games.filter(g => g.opponent !== opp);
  const a = compare(games.filter(g => g.opponent === opp && g.season === past), other, m), b = compare(games.filter(g => g.opponent === opp && g.season === now), other, m);
  if (a && b && a.n >= 3) h2h.push({ cluster: [team, opp].sort().join(), first: a.gap, later: b.gap, n: b.n, nFirst: a.n });
}

// 3. Home edge of each team against the league's, first and second half of each
// season; and what happened in clashes of home and road records.
const venue = [], clash = [], edge = [];
for (const [team, games] of data.teams) for (const [season, list] of group(games, g => g.season)) {
  const sorted = [...list].reverse(), cut = Math.floor(sorted.length / 2);
  const split = l => mean(l.filter(g => g.home).map(g => g.fair)) - mean(l.filter(g => !g.home).map(g => g.fair));
  venue.push({ cluster: team, first: split(sorted.slice(0, cut)), later: split(sorted.slice(cut)), n: 1, nFirst: cut / 2, season });
}
for (const g of [...data.teams.values()].flat().filter(g => g.home)) {
  edge.push(g.margin);
  const rate = (team, home) => { const l = data.teams.get(team).filter(x => x.season === g.season && x.date < g.date && x.home === home); return l.length >= 8 ? mean(l.map(x => (x.margin > 0 ? 100 : 0))) : null; };
  const h = rate(g.team, true), v = rate(g.opponent, false);
  if (h != null && v != null) clash.push({ gap: h - v, won: g.margin > 0 });
}
const bands = [[-101, -20], [-20, 0], [0, 20], [20, 40], [40, 101]].map(([from, to]) => { const l = clash.filter(c => c.gap >= from && c.gap < to), w = l.filter(c => c.won).length; return { from, to, n: l.length, homeWins: w, rate: w / l.length }; });

// 4. Absences: the first half of the games missed, then the second half. Each half
// has its own reference games (alternate ones), or a lucky reference would make
// both halves look alike.
const mates = [], side = [], jumps = [], nextSeason = [];
const alternate = (list, i) => list.filter((_, j) => j % 2 === i);
for (const [team, games] of data.teams) {
  for (const season of seasons) {
    const inSeason = data.players.map(p => ({ ...p, games: p.games.filter(g => g.season === season && g.team === team) })).filter(p => p.games.length).map(p => ({ ...p, team }));
    for (const { player } of keyPlayers(inSeason, team, 3)) {
      const { missed, played } = absences(player, games.filter(g => g.season === season));
      const old = [...missed].reverse(), cut = Math.floor(old.length / 2);
      if (cut < 2) continue;
      const parts = [old.slice(0, cut), old.slice(cut)], ids = parts.map(l => new Set(l.map(g => g.gameId)));
      const refs = [0, 1].map(i => alternate(played, i)), withHim = refs.map(l => new Set(l.map(g => g.gameId)));
      const [a, b] = parts.map((l, i) => compare(l, refs[i], g => g.fair));
      if (a && b) side.push({ cluster: team, first: a.gap, later: b.gap, n: b.n, nFirst: a.n });
      for (const m of inSeason) {
        if (m.id === player.id) continue;
        for (const key of ['pts', 'reb', 'ast']) {
          const [x, y] = ids.map((s, i) => compare(m.games.filter(g => s.has(g.gameId)), m.games.filter(g => withHim[i].has(g.gameId)), g => standard(g, key, sd)));
          if (!x || !y || x.n < 3 || y.n < 2 || mean(m.games.map(g => g.minutes)) < 15) continue;
          mates.push({ cluster: team, first: x.gap, later: y.gap, n: y.n, nFirst: x.n });
          if (key === 'pts' && x.gap * sd.pts >= 5) jumps.push({ first: x.gap * sd.pts, later: y.gap * sd.pts, n: y.n, over: y.used.filter(g => standard(g, key, sd) > y.reference).length });
        }
      }
    }
  }
}

// The same absence and teammate one season later.
for (const [team, games] of data.teams) for (const { player } of keyPlayers(data.players.map(p => ({ ...p, games: p.games.filter(g => g.season === past && g.team === team), team: p.games.some(g => g.season === past && g.team === team) ? team : null })), team, 3)) {
  const full = data.players.find(p => p.id === player.id);
  const { missed, played } = absences({ ...full, team }, games), out = new Set(missed.map(g => g.gameId)), withHim = new Set(played.map(g => g.gameId));
  for (const m of data.players) for (const key of ['pts', 'reb', 'ast']) {
    if (m.id === player.id) continue;
    const own = m.games.filter(g => g.team === team), value = g => standard(g, key, sd);
    const [x, y] = [past, now].map(s => compare(own.filter(g => g.season === s && out.has(g.gameId)), own.filter(g => withHim.has(g.gameId)), value, 4));
    if (!x || !y || x.n < 3 || y.n < 2 || mean(own.map(g => g.minutes)) < 15) continue;
    nextSeason.push({ cluster: team, first: x.gap, later: y.gap, n: y.n, nFirst: x.n });
  }
}

const dates = rows.map(r => r.date).sort();
const evidence = {
  measuredAt: new Date().toISOString().slice(0, 10), from: dates[0], to: dates.at(-1), seasons, games: data.teams.size ? [...data.teams.values()].flat().length / 2 : 0, excludedPartial: data.partial,
  protocol: 'share: parte de la diferencia vista primero que seguía ahí después, con intervalo del 95 % (remuestreo por jugador, pareja o equipo). repeats: el intervalo queda por encima de cero. k: partidos con los que se conserva la mitad.',
  homeEdge: mean(edge),
  kinds: { vs_opponent: { ...kept(vs), notable: follow(notable), others: follow(rest1) }, h2h: kept(h2h), venue: kept(venue), absence_team: kept(side), absence_player: { ...kept(mates), notable: follow(jumps), nextSeason: kept(nextSeason) } },
  clash: { minGamesEach: 8, n: clash.length, bands }
};
const round = v => (typeof v === 'number' ? Number(v.toPrecision(4)) : Array.isArray(v) ? v.map(round) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, round(x)])) : v);
const text = JSON.stringify(round(evidence), null, 1);
console.log(text);
if (rest.includes('--write')) writeFileSync(new URL('../src/lib/nba/trend-evidence.json', import.meta.url), `${text}\n`);
