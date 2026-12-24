// Builds the football data the site serves, evaluates the goals model and
// measures which kinds of trend last. Sources: openfootball (public domain).
//   node scripts/sports/build-football.mjs <folder with england, espana, italy,
//        deutschland, europe, south-america and football.json checkouts> <folder with
//        the Wikipedia pages of the season, as fetch-wikipedia.mjs saves them>
import { writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { readLeague } from './football-source.mjs';
import { group, kept, mean, rounded, seasonPairs } from './repeatability.mjs';
import { LEAGUES, shortClub } from '../../src/lib/sports/football/leagues.js';
import { FOOTBALL_MODEL, createFootballState, ensureSeason, applyFootballMatch, predictFootball } from '../../src/lib/models/football-goals.js';
import { unpack, withResults, replay, clubMatches } from '../../src/lib/sports/football/league.js';
import { leaguePages, parseResults, parseScorers } from '../../src/lib/sports/football/wikipedia.js';
import { readPages } from './wikipedia-pages.mjs';
import { scoreForecasts } from '../../src/lib/stats/calibration.js';

const root = process.argv[2], pages = readPages(process.argv[3]), CURRENT = 2026, SQUADS = 2025; // SQUADS: last season with line-ups
const out = new URL('../../src/lib/server/sports-data/football/', import.meta.url);
mkdirSync(out, { recursive: true });
const day = d => Number(d.replaceAll('-', ''));
const leagues = [];

for (const league of LEAGUES) {
  const all = readLeague(root, league.id), written = new Map();
  for (const m of all) for (const [k, n] of [[m.h, m.home], [m.a, m.away]]) { if (!written.has(k)) written.set(k, new Set()); written.get(k).add(n); }
  const ids = [...written.keys()], at = new Map(ids.map((k, i) => [k, i])), played = all.filter(m => m.ft);
  const base = { league: league.id, season: CURRENT, asOf: played.at(-1).date, source: 'openfootball', clubs: ids.map(k => [k, shortClub(written.get(k), k)]),
    matches: played.map(m => [day(m.date), at.get(m.h), at.get(m.a), ...m.ft, ...(m.ht ?? [null, null]), m.season]),
    fixtures: all.filter(m => !m.ft && m.season === CURRENT).map(m => [day(m.date), m.time, at.get(m.h), at.get(m.a), m.round]) };
  // Results since the last openfootball update come from the league's Wikipedia page.
  const names = leaguePages(league.id, CURRENT), fresh = { season: CURRENT, ...parseResults(pages.get(names.results).text), scorers: parseScorers(pages.get(names.page).text) };
  const now = withResults(unpack(base), fresh);
  if (now.unmatched || fresh.results.some(([h, a, hg, ag]) => now.matches.some(m => m.season === CURRENT && m.h === h && m.a === a && (m.hg !== hg || m.ag !== ag)))) throw new Error(`${league.id}: las dos fuentes no coinciden`);
  const file = { ...base, asOf: now.asOf, source: now.source, scorers: now.scorers, codes: fresh.codes, matches: now.matches.map(m => [day(m.date), at.get(m.h), at.get(m.a), m.hg, m.ag, ...(m.half ?? [null, null]), m.season]),
    fixtures: now.fixtures.map(f => [f.date && day(f.date), f.time, at.get(f.h), at.get(f.a), f.round]) };
  writeFileSync(new URL(`${league.id}.json`, out), JSON.stringify(file));

  // Line-ups: one row per player and match played.
  const withTeams = all.filter(m => m.season === SQUADS && m.lineups?.every(Boolean)), squads = {};
  withTeams.forEach((m, i) => [m.h, m.a].forEach((club, side) => {
    for (const p of m.lineups[side]) {
      const goals = m.goals?.[side].filter(g => g.name === p.name && !g.own) ?? [];
      const own = (squads[club] ??= {}), row = (own[p.name] ??= []);
      row.push([i, p.on, p.off, goals.length, goals.filter(g => g.penalty).length]);
    }
  }));
  // Own goals never match a scorer; any other goal without a player is a reading fault.
  const lost = withTeams.reduce((s, m) => s + [0, 1].reduce((t, side) => t + (m.goals?.[side] ?? []).filter(g => !g.own && !m.lineups[side].some(p => p.name === g.name)).length, 0), 0);
  if (withTeams.length) writeFileSync(new URL(`squads-${league.id}.json`, out), JSON.stringify({ season: SQUADS, matches: withTeams.map(m => [day(m.date), m.h, m.a]), squads }));
  leagues.push({ league, data: unpack(file), squads: withTeams.length ? squads : null, withTeams });
  console.log(league.id, played.length, 'partidos hasta', file.asOf, '| con alineación', withTeams.length, '| goles sin jugador', lost);
}

// ── Model: settings chosen on 2021–2023; 2024 and 2025 only measure ──
const round = v => Number(v.toFixed(4)), rows = [];
for (const { league, data } of leagues) {
  const state = createFootballState(), clubs = new Map(), base = { home: 0, draw: 0, away: 0, over: 0, both: 0, n: 0 };
  for (const m of data.matches) { if (!clubs.has(m.season)) clubs.set(m.season, new Set()); clubs.get(m.season).add(m.h).add(m.a); }
  for (const m of data.matches) {
    ensureSeason(state, { season: m.season, clubs: [...clubs.get(m.season)] });
    const result = m.hg > m.ag ? 'home' : m.hg < m.ag ? 'away' : 'draw', over = m.hg + m.ag > 2.5, both = m.hg > 0 && m.ag > 0;
    if (m.season >= 2024) rows.push({ league: league.id, season: m.season, result, over, both, p: predictFootball(state, m.h, m.a), base: { ...base } });
    else { base[result]++; base.n++; if (over) base.over++; if (both) base.both++; }
    applyFootballMatch(state, m);
  }
}
const score3 = (l, p) => ({ logLoss: round(-mean(l.map(r => Math.log(p(r)[r.result])))), brier: round(mean(l.map(r => ['home', 'draw', 'away'].reduce((s, k) => s + (p(r)[k] - (r.result === k ? 1 : 0)) ** 2, 0)))) });
const yes = (l, p, hit) => scoreForecasts(l.map(r => ({ p: p(r), outcome: hit(r) ? 'hit' : 'miss' })));
const usual = r => ({ home: r.base.home / r.base.n, draw: r.base.draw / r.base.n, away: r.base.away / r.base.n });
const test = l => {
  const favourite = r => ['home', 'draw', 'away'].reduce((a, b) => (r.p.result[b] > r.p.result[a] ? b : a)), reference = score3(l, usual), own = score3(l, r => r.p.result);
  const over = yes(l, r => r.p.over25, r => r.over), overRef = yes(l, r => r.base.over / r.base.n, r => r.over), both = yes(l, r => r.p.bothScore, r => r.both), bothRef = yes(l, r => r.base.both / r.base.n, r => r.both);
  return { matches: l.length, result: { ...own, referenceLogLoss: reference.logLoss, referenceBrier: reference.brier, favouriteWon: round(mean(l.map(r => (favourite(r) === r.result ? 1 : 0)))) },
    over25: { brier: round(over.brier), referenceBrier: round(overRef.brier) }, bothScore: { brier: round(both.brier), referenceBrier: round(bothRef.brier) } };
};
const homeWin = yes(rows.filter(r => r.season < 2026), r => r.p.result.home, r => r.result === 'home');
const evaluation = { model: FOOTBALL_MODEL, settingsFrom: '2021–2023', tests: [2024, 2025, 2026].map(season => ({ season, ...test(rows.filter(r => r.season === season)) })),
  byLeague: LEAGUES.map(l => ({ league: l.id, ...test(rows.filter(r => r.league === l.id && r.season < 2026)) })), homeReliability: homeWin.reliability.map(b => ({ meanP: round(b.meanP), observed: round(b.observed), n: b.n })) };
writeFileSync(new URL('../../src/lib/models/evaluations/football-goals-1.0.0.json', import.meta.url), `${JSON.stringify(evaluation, null, 1)}\n`);

// ── Which trends last ──
const venue = [], h2h = [], form = [], goals = [], absence = [], absencePlayer = [];
for (const { league, data, squads, withTeams } of leagues) {
  const { matches } = replay(data);
  for (const [id] of data.clubs) {
    const own = clubMatches(matches, id).reverse(), key = `${league.id}:${id}`;
    venue.push(...seasonPairs(key, own, g => g.home, g => g.fair, { min: 12, reference: 12 }));
    // Meetings are two a year: the first ones against the next ones.
    for (const [rival, l] of group(own, g => g.opponent)) if (l.length >= 6) { const cut = l.length >> 1; h2h.push({ cluster: [key, rival].sort().join(), nFirst: cut, n: l.length - cut, first: mean(l.slice(0, cut).map(g => g.fair)), later: mean(l.slice(cut).map(g => g.fair)) }); }
    for (const l of group(own, g => g.season).values()) for (let i = 10; i + 10 <= l.length; i += 5) form.push({ cluster: key, nFirst: 5, n: 5, first: mean(l.slice(i - 5, i).map(g => g.fair)), later: mean(l.slice(i, i + 5).map(g => g.fair)) });
    const expected = new Map(matches.map(m => [m.i, m.eh + m.ea])), extra = g => g.total - expected.get(g.i);
    for (const l of group(own, g => g.season).values()) if (l.length >= 30) { const cut = l.length >> 1; goals.push({ cluster: key, nFirst: cut, n: l.length - cut, first: mean(l.slice(0, cut).map(extra)), later: mean(l.slice(cut).map(extra)) }); }
  }
  if (!squads) continue;
  const fair = new Map(matches.filter(m => m.season === SQUADS).map(m => [`${m.h}:${m.a}`, m.hg - m.ag - (m.eh - m.ea)]));
  for (const [club, players] of Object.entries(squads)) {
    const own = withTeams.map((m, i) => ({ i, m })).filter(({ m }) => m.h === club || m.a === club).map(({ i, m }) => ({ i, v: fair.get(`${m.h}:${m.a}`) * (m.h === club ? 1 : -1) }));
    for (const [name, l] of Object.entries(players)) {
      const starts = new Set(l.filter(g => g[1] === 0).map(g => g[0])), from = l[0][0], until = l.at(-1)[0], span = own.filter(g => g.i >= from && g.i <= until), without = span.filter(g => !starts.has(g.i)), withHim = span.filter(g => starts.has(g.i)), cut = without.length >> 1;
      if (starts.size < 18 || cut < 2) continue;
      absence.push({ cluster: `${league.id}:${club}`, nFirst: cut, n: without.length - cut, first: mean(without.slice(0, cut).map(g => g.v)) - mean(withHim.filter((_, j) => j % 2 === 0).map(g => g.v)), later: mean(without.slice(cut).map(g => g.v)) - mean(withHim.filter((_, j) => j % 2).map(g => g.v)) });
    }
    // Goals of the other two top scorers while one of them does not start.
    const starters = Object.entries(players).map(([name, l]) => ({ name, goals: l.reduce((t, g) => t + g[3], 0), at: new Map(l.filter(g => g[1] === 0).map(g => [g[0], g[3]])) })).filter(p => p.at.size >= 12).sort((a, b) => b.goals - a.goals).slice(0, 3);
    for (const star of starters) for (const mate of starters) {
      if (star === mate) continue;
      const list = [...mate.at].sort((a, b) => a[0] - b[0]), without = list.filter(([i]) => !star.at.has(i)), withHim = list.filter(([i]) => star.at.has(i)), cut = without.length >> 1, avg = l => mean(l.map(g => g[1]));
      if (cut < 2 || withHim.length < 8) continue;
      absencePlayer.push({ cluster: `${league.id}:${club}`, nFirst: cut, n: without.length - cut, first: avg(without.slice(0, cut)) - avg(withHim.filter((_, j) => j % 2 === 0)), later: avg(without.slice(cut)) - avg(withHim.filter((_, j) => j % 2)) });
    }
  }
}
const evidence = { measuredAt: new Date().toISOString().slice(0, 10), from: leagues.map(l => l.data.matches[0].date).sort()[0], to: leagues.map(l => l.data.asOf).sort().at(-1), matches: leagues.reduce((s, l) => s + l.data.matches.length, 0),
  kinds: { venue: kept(venue), h2h: kept(h2h), form: kept(form), goals: kept(goals), absence_team: kept(absence), absence_player: kept(absencePlayer) } };
writeFileSync(new URL('../../src/lib/sports/football/trend-evidence.json', import.meta.url), `${JSON.stringify(rounded(evidence), null, 1)}\n`);
console.log(JSON.stringify(evaluation.tests, null, 0), '\n', Object.entries(evidence.kinds).map(([k, v]) => `${k}: ${(100 * v.share).toFixed(1)} % [${v.interval.map(x => (100 * x).toFixed(0))}] pares ${v.pairs} ${v.repeats}`).join('\n '), readdirSync(out).length);
