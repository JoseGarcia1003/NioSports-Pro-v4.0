#!/usr/bin/env node
// Trains and evaluates the NBA props model. Input: a JSON export of
// public.nba_player_games with { game, player, date, team, opponent, home, minutes,
// pts, reb, ast, fg3m, fga, fg3a, fta, oreb, tov } per row.
//   node scripts/train-nba-props.mjs rows.json [--split 2026-02-15] [--write]
// Scores come from a model trained only before the split. With --write, the
// published coefficients are refitted with the same procedure on every game.
import { readFileSync, writeFileSync } from 'node:fs';
import { MODEL_STATS } from '../src/lib/models/nba-props-model.js';
import { examples, train, score, summary, compareSelections } from './lib/nba-props-backtest.mjs';

const VERSION = '1.0.0';
const [file, ...flags] = process.argv.slice(2);
if (!file) { console.error('usage: train-nba-props.mjs rows.json [--split YYYY-MM-DD] [--write]'); process.exit(2); }
const split = flags.includes('--split') ? flags[flags.indexOf('--split') + 1] : '2026-02-15';
const rows = JSON.parse(readFileSync(file, 'utf8'));
const set = examples(rows);
const trainSet = set.filter(e => e.date < split), testSet = set.filter(e => e.date >= split);
const fitted = train(trainSet);
const days = l => ({ from: l[0].date, to: l.at(-1).date });
const newSeason = testSet.filter(e => e.date >= '2026-09-01'), sameSeason = testSet.filter(e => e.date < '2026-09-01');
const evaluation = {
  model: `nba-props@${VERSION}`, evaluatedAt: new Date().toISOString().slice(0, 10), split,
  protocol: 'Cada partido se predice solo con partidos anteriores. Variables y parámetros elegidos con partidos previos al corte; el periodo de prueba se evaluó después, con el modelo ya fijado.',
  line: 'Línea de referencia propia: mediana de los 10 partidos previos ajustada a ,5. No es la línea de las casas.',
  dataset: { source: 'stats.nba.com (box score oficial) vía public.nba_player_games', rows: rows.length, players: new Set(testSet.map(e => e.player)).size, population: 'Jugadores con al menos 10 partidos previos y 12 minutos de media en los últimos 5.' },
  training: { ...days(trainSet), n: trainSet.length },
  test: { ...days(sameSeason), n: sameSeason.length, stats: Object.fromEntries(MODEL_STATS.map(s => [s, summary(score(sameSeason, s, fitted))])), signals: compareSelections(rows, sameSeason, fitted) },
  newSeason: newSeason.length ? { ...days(newSeason), n: newSeason.length, stats: Object.fromEntries(MODEL_STATS.map(s => { const r = summary(score(newSeason, s, fitted)); delete r.reliability; return [s, r]; })), signals: compareSelections(rows, newSeason, fitted) } : null,
  limitations: [
    'La línea de referencia no es la del mercado: estas cifras no miden ventaja frente a las casas ni rentabilidad.',
    'El modelo no conoce lesiones ni alineaciones confirmadas.',
    'Una sola temporada completa de entrenamiento.',
    'Los coeficientes publicados se reajustan con todos los partidos disponibles; las métricas corresponden al ajuste previo al corte.'
  ]
};
console.log(JSON.stringify(evaluation, null, 1));
if (flags.includes('--write')) {
  const round = v => (typeof v === 'number' ? Number(v.toPrecision(10)) : Array.isArray(v) ? v.map(round) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, round(x)])) : v);
  const out = { version: VERSION, trainedAt: evaluation.evaluatedAt, trainedThrough: set.at(-1).date, stats: train(set) };
  writeFileSync(new URL('../src/lib/models/nba-props-coefficients.json', import.meta.url), `${JSON.stringify(round(out), null, 1)}\n`);
  writeFileSync(new URL(`../src/lib/models/evaluations/nba-props-${VERSION}.json`, import.meta.url), `${JSON.stringify(round(evaluation), null, 1)}\n`);
}
