#!/usr/bin/env node
// Trains and evaluates the NBA props model. Input: a JSON export of
// public.nba_player_games with { game, player, date, team, opponent, home, minutes,
// pts, reb, ast, fg3m, fga, fg3a, fta, oreb, tov } per row.
//   node scripts/train-nba-props.mjs rows.json --cuts 2026-11-01,2026-12-01 [--lines lines.json] [--write]
// Rolling evaluation: the games from each cut to the next are scored by a model
// trained only on games before that cut. --lines compares points with sportsbook
// lines: [{ player, date, books: [{ point, over, under }] }]. With --write, the
// published coefficients are refitted with the same procedure on every game.
import { readFileSync, writeFileSync } from 'node:fs';
import { MODEL_STATS } from '../src/lib/models/nba-props-model.js';
import { examples, train, score, summary, selections, describeSelection, marketComparison } from './lib/nba-props-backtest.mjs';

const VERSION = '1.1.0';
const [file, ...flags] = process.argv.slice(2);
const option = name => (flags.includes(name) ? flags[flags.indexOf(name) + 1] : null);
if (!file || !option('--cuts')) { console.error('usage: train-nba-props.mjs rows.json --cuts YYYY-MM-DD[,YYYY-MM-DD] [--lines lines.json] [--write]'); process.exit(2); }
const cuts = option('--cuts').split(',');
const rows = JSON.parse(readFileSync(file, 'utf8'));
const lines = option('--lines') ? JSON.parse(readFileSync(option('--lines'), 'utf8')) : [];
const set = examples(rows);
const folds = cuts.map((from, i) => {
  const games = set.filter(e => e.date >= from && (!cuts[i + 1] || e.date < cuts[i + 1]));
  return { games, model: train(set.filter(e => e.date < from)) };
});
const tested = folds.flatMap(f => f.games);
const picks = folds.map(f => selections(rows, f.games, f.model));
const market = folds.map(f => ({ from: f.games[0].date, ...marketComparison(f.games, lines, f.model) })).filter(m => m.n);
const evaluation = {
  model: `nba-props@${VERSION}`, evaluatedAt: new Date().toISOString().slice(0, 10), cuts,
  protocol: 'Cada partido se predice solo con partidos anteriores, con un modelo reentrenado al comienzo de cada mes. El método se fijó antes, con partidos previos al 15/02/2026.',
  line: 'Línea de referencia propia: mediana de los 10 partidos previos ajustada a ,5. No es la línea de las casas.',
  dataset: { source: 'stats.nba.com (box score oficial) vía public.nba_player_games', rows: rows.length, players: new Set(tested.map(e => e.player)).size, population: 'Jugadores con al menos 10 partidos previos y 12 minutos de media en los últimos 5.' },
  test: { from: tested[0].date, to: tested.at(-1).date, n: tested.length,
    stats: Object.fromEntries(MODEL_STATS.map(s => [s, summary(folds.flatMap(f => score(f.games, s, f.model)))])),
    signals: { rulesOnly: describeSelection(picks.flatMap(p => p.rulesOnly)), rulesAndModel: describeSelection(picks.flatMap(p => p.rulesAndModel)) } },
  market,
  limitations: [
    'La línea de referencia es más fácil que la del mercado: los aciertos contra ella no miden ventaja frente a las casas ni rentabilidad.',
    'El modelo no conoce lesiones ni alineaciones confirmadas.',
    'Los coeficientes publicados se reajustan con todos los partidos disponibles; las métricas corresponden a los ajustes previos a cada mes.'
  ]
};
console.log(JSON.stringify(evaluation, null, 1));
if (flags.includes('--write')) {
  const round = v => (typeof v === 'number' ? Number(v.toPrecision(10)) : Array.isArray(v) ? v.map(round) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, round(x)])) : v);
  const out = { version: VERSION, trainedAt: evaluation.evaluatedAt, trainedThrough: set.at(-1).date, stats: train(set) };
  writeFileSync(new URL('../src/lib/models/nba-props-coefficients.json', import.meta.url), `${JSON.stringify(round(out), null, 1)}\n`);
  writeFileSync(new URL(`../src/lib/models/evaluations/nba-props-${VERSION}.json`, import.meta.url), `${JSON.stringify(round(evaluation), null, 1)}\n`);
}
