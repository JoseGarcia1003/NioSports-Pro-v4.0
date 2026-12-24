// Builds the tennis data the site serves, evaluates the level model and measures
// which kinds of trend last. Source: the draws of every ATP and WTA event on
// Wikipedia (CC BY-SA 4.0), as fetch-wikipedia.mjs saves them.
//   node scripts/sports/build-tennis.mjs <folder with the season pages and draws>
//        <folder with «Current tennis rankings»> [--grid]
import { writeFileSync, mkdirSync } from 'node:fs';
import { group, kept, mean, rounded, seasonPairs } from './repeatability.mjs';
import { readPages } from './wikipedia-pages.mjs';
import { parseDraw, parseSeason, parseRanking } from '../../src/lib/sports/tennis/wikipedia.js';
import { TOURS, drawMatches, pack, unpackTour, replayTour, playerMatches, playerKey, setPlan } from '../../src/lib/sports/tennis/tour.js';
import { TENNIS_MODEL, TENNIS_SPEC } from '../../src/lib/models/tennis-elo.js';
import { scoreForecasts } from '../../src/lib/stats/calibration.js';

const pages = readPages(process.argv[2]), rankings = readPages(process.argv[3]).get('Current tennis rankings'), FROM = 2015, TO = 2026;
const out = new URL('../../src/lib/server/sports-data/tennis/', import.meta.url);
mkdirSync(out, { recursive: true });
const read = rankings.at.slice(0, 10), tours = [];
for (const { id, name } of TOURS) {
  const women = id === 'wta', events = [], matches = [], missing = [];
  for (let season = FROM; season <= TO; season++) {
    const page = pages.get(`${season} ${name} Tour`) ?? pages.get(`${season} ${name} World Tour`); if (!page) throw new Error(`${season} ${name}: falta la temporada`);
    for (const [draw, info] of parseSeason(page.text, season, women)) {
      if (!draw.startsWith(`${season} `)) continue; // a link to another edition
      const list = pages.get(draw) ? parseDraw(pages.get(draw).text) : []; if (list.length < 3) { missing.push(draw); continue; }
      const event = { draw, season, ...info, level: info.level ?? '250' }; events.push(event); matches.push(...drawMatches(event, list));
    }
  }
  matches.sort((a, b) => a.date.localeCompare(b.date) || (a.event < b.event ? -1 : a.event > b.event ? 1 : 0) || a.round - b.round);
  const next = pages.get(`${TO + 1} ${name} Tour`), calendar = next ? [...parseSeason(next.text, TO + 1, women, { ahead: true })].map(([draw, e]) => ({ draw, season: TO + 1, ...e })) : [];
  const ranking = parseRanking(rankings.text, women), file = { ...pack(id, events, matches, read), calendar, ranking: { asOf: ranking.asOf, rows: ranking.rows.map(r => ({ ...r, id: playerKey(r.player) })) } };
  writeFileSync(new URL(`${id}.json`, out), JSON.stringify(file));
  tours.push({ id, data: unpackTour(file) });
  console.log(name, events.length, 'torneos', matches.length, 'partidos', file.players.length, 'jugadores | sin cuadro', missing.length, '| calendario', calendar.length);
}

// ── Model: settings chosen on 2018–2022; 2023 onwards only measures ──
const CHOICE = [2018, 2019, 2020, 2021, 2022], round = v => Number(v.toFixed(4)), counted = m => m.status !== 'walkover';
const loss = spec => mean(tours.flatMap(t => replayTour(t.data, spec).matches.filter(m => counted(m) && CHOICE.includes(m.season)).map(m => -Math.log(m.p))));
if (process.argv.includes('--grid')) {
  const grid = { step: [140, 170, 200, 240, 280], offset: [6, 10, 16, 24], power: [.3, .36, .42, .5], surface: [.2, .25, .3, .35, .4, .5], scale: [.8, .85, .9, .95, 1], long: [1.2, 1.3, 1.4, 1.5, 1.6], rust: [0, .001, .002, .004, .006, .01] };
  let best = { ...TENNIS_SPEC }, low = loss(best);
  for (let r = 0; r < 2; r++) for (const [k, values] of Object.entries(grid)) for (const x of values) { const spec = { ...best, [k]: x }, l = loss(spec); if (l < low - 1e-6) { best = spec; low = l; } }
  const chosen = tours.flatMap(t => replayTour(t.data, best).matches.filter(m => m.status === 'completed' && CHOICE.includes(m.season)));
  const last = Object.fromEntries([3, 5].map(b => { const l = chosen.filter(m => m.bestOf === b); return [b, mean(l.map(m => (m.sets.length === b ? 1 : 0))) / mean(l.map(m => setPlan(m.p, b, { ...best, last: { 3: 1, 5: 1 } }).decider))]; }));
  console.log('mejor ajuste', low, { ...best, last }); process.exit();
}
const runs = tours.map(t => ({ ...t, ...replayTour(t.data) })), tested = runs.flatMap(r => r.matches.filter(m => counted(m) && m.season >= 2023).map(m => ({ ...m, tour: r.id })));
// Reference: the better-ranked player by the model wins as often as favourites did before 2023.
const past = runs.flatMap(r => r.matches.filter(m => counted(m) && CHOICE.includes(m.season))), usual = mean(past.map(m => (m.p > .5 ? 1 : 0)));
const measure = l => ({ matches: l.length, logLoss: round(mean(l.map(m => -Math.log(m.p)))), brier: round(mean(l.map(m => (1 - m.p) ** 2))), referenceLogLoss: round(mean(l.map(m => -Math.log(m.p > .5 ? usual : 1 - usual)))), favouriteWon: round(mean(l.map(m => (m.p > .5 ? 1 : 0)))) });
const full = tested.filter(m => m.status === 'completed' && m.sets.length >= (m.bestOf + 1) / 2), last = best => { const l = full.filter(m => m.bestOf === best), before = past.filter(m => m.status === 'completed' && m.bestOf === best), base = mean(before.map(m => (m.sets.length === best ? 1 : 0)));
  const rows = l.map(m => ({ p: setPlan(m.p, best).decider, outcome: m.sets.length === best ? 'hit' : 'miss' })); return { matches: l.length, expected: round(mean(rows.map(r => r.p))), observed: round(mean(rows.map(r => (r.outcome === 'hit' ? 1 : 0)))), brier: round(scoreForecasts(rows).brier), referenceBrier: round(scoreForecasts(rows.map(r => ({ ...r, p: base }))).brier) }; };
const reliability = scoreForecasts(tested.map((m, i) => (i % 2 ? { p: m.p, outcome: 'hit' } : { p: 1 - m.p, outcome: 'miss' }))).reliability;
const evaluation = { model: TENNIS_MODEL, settingsFrom: '2018–2022', tests: [2023, 2024, 2025, 2026].map(season => ({ season, ...measure(tested.filter(m => m.season === season)) })), byTour: TOURS.map(t => ({ tour: t.id, ...measure(tested.filter(m => m.tour === t.id)) })),
  bySurface: ['hard', 'clay', 'grass'].map(s => ({ surface: s, ...measure(tested.filter(m => m.surface === s)) })), lastSet: { 3: last(3), 5: last(5) }, reliability: reliability.map(b => ({ meanP: round(b.meanP), observed: round(b.observed), n: b.n })) };
writeFileSync(new URL('../../src/lib/models/evaluations/tennis-elo-1.0.0.json', import.meta.url), `${JSON.stringify(evaluation, null, 1)}\n`);

// ── Which trends last ──
const all = runs.flatMap(r => Object.keys(r.data.players).map(id => ({ key: `${r.id}:${id}`, list: playerMatches(r.matches, id).reverse() }))).filter(p => p.list.length >= 30);
// What a player of that level usually does in the same situation, by tenths of the chance.
const fair = items => { const cells = group(items, x => Math.min(9, Math.floor(10 * x.p))), usual = new Map([...cells].map(([k, l]) => [k, mean(l.map(x => x.v))])); return items.map(x => ({ ...x, r: x.v - usual.get(Math.min(9, Math.floor(10 * x.p))) })); };
const bySeason = (test, spread = g => [{ v: g.won }]) => { const items = fair(all.flatMap(({ key, list }) => list.filter(test).flatMap(g => spread(g).map(x => ({ ...x, key, season: g.season, p: g.p })))));
  return [...group(items, x => x.key)].flatMap(([key, l]) => { const s = [...group(l, x => x.season)].filter(([, x]) => x.length >= 5).sort((a, b) => a[0] - b[0]); return s.slice(1).flatMap(([y, x], i) => (y === s[i][0] + 1 ? [{ cluster: key, first: mean(s[i][1].map(g => g.r)), later: mean(x.map(g => g.r)), nFirst: s[i][1].length, n: x.length }] : [])); }); };
const h2h = [], surface = [], form = [], slam = [];
for (const { key, list } of all) {
  const off = g => g.won - g.p;
  for (const [rival, l] of group(list, g => g.opponent)) if (l.length >= 6 && key.split(':')[1] < rival) { const cut = l.length >> 1; h2h.push({ cluster: [key, rival].join(), nFirst: cut, n: l.length - cut, first: mean(l.slice(0, cut).map(off)), later: mean(l.slice(cut).map(off)) }); }
  for (const s of ['clay', 'grass']) surface.push(...seasonPairs(key, list, g => g.surface === s, g => g.won, { min: 5, reference: 10 }));
  slam.push(...seasonPairs(key, list, g => g.level === 'slam', off, { min: 4, reference: 12 }));
  for (let i = 10; i + 10 <= list.length; i += 10) form.push({ cluster: key, nFirst: 10, n: 10, first: mean(list.slice(i - 10, i).map(off)), later: mean(list.slice(i, i + 10).map(off)) });
}
const evidence = { measuredAt: new Date().toISOString().slice(0, 10), from: runs.map(r => r.matches[0].date).sort()[0], to: runs.map(r => r.matches.at(-1).date).sort().at(-1), matches: runs.reduce((s, r) => s + r.matches.filter(counted).length, 0),
  kinds: { surface: kept(surface), h2h: kept(h2h), form: kept(form), level: kept(slam), decider: kept(bySeason(g => g.decider)), comeback: kept(bySeason(g => g.firstLost && g.status === 'completed')), tiebreak: kept(bySeason(g => g.ties.length, g => g.ties.map(v => ({ v })))) },
  usual: { decider: .5, tiebreak: .5, comeback: round(mean(runs.flatMap(r => r.matches.filter(m => m.status === 'completed' && m.sets.length && m.season >= 2023).map(m => (m.sets[0][0] < m.sets[0][1] ? 1 : 0))))) } };
writeFileSync(new URL('../../src/lib/sports/tennis/trend-evidence.json', import.meta.url), `${JSON.stringify(rounded(evidence), null, 1)}\n`);
console.log(evaluation.tests.map(t => JSON.stringify(t)).join('\n'), '\n', JSON.stringify(evaluation.lastSet), JSON.stringify(evaluation.reliability), '\n', Object.entries(evidence.kinds).map(([k, v]) => `${k}: ${(100 * v.share).toFixed(1)} % [${v.interval.map(x => (100 * x).toFixed(0))}] pares ${v.pairs} ${v.repeats} k ${v.k?.toFixed(0)}`).join('\n '));
