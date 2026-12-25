#!/usr/bin/env node
// Trains and evaluates the NBA props model. Input: the text returned by
// public.nba_model_rows (one complete player-game per line).
//   node scripts/train-nba-props.mjs rows.csv --cuts 2026-10-01,2026-11-01 [--lines lines.json] [--write]
// Rolling evaluation: the games from each cut to the next are scored by a model
// trained only on games before that cut. --lines compares points with sportsbook
// lines: [{ player, date, books: [{ point, over, under }] }]. With --write, the
// published coefficients are refitted with the same procedure on every game.
import './lib/register-lib.mjs';
import { readFileSync } from 'node:fs';
const { MODEL_STATS, parseRows } = await import('../src/lib/models/nba-props-model.js');
const { examples, withoutAbsences, train, score, summary, dayBootstrap, selections, describeSelection, marketComparison } = await import('./lib/nba-props-backtest.mjs');

const VERSION = '2.0.0';
const [file, ...flags] = process.argv.slice(2);
const option = name => (flags.includes(name) ? flags[flags.indexOf(name) + 1] : null);
if (!file || !option('--cuts')) { console.error('usage: train-nba-props.mjs rows.csv --cuts YYYY-MM-DD[,YYYY-MM-DD] [--lines lines.json] [--write]'); process.exit(2); }
const cuts = option('--cuts').split(',');
const rows = parseRows(readFileSync(file, 'utf8').trim());
const lines = option('--lines') ? JSON.parse(readFileSync(option('--lines'), 'utf8')) : [];
const set = examples(rows), before = withoutAbsences(set);
const between = (list, i) => list.filter(e => e.date >= cuts[i] && (!cuts[i + 1] || e.date < cuts[i + 1]));
const folds = cuts.map((from, i) => ({ games: between(set, i), model: train(set.filter(e => e.date < from)),
  oldGames: between(before, i), oldModel: train(before.filter(e => e.date < from), { drift: false }) }));
const tested = folds.flatMap(f => f.games);
const picks = folds.map(f => selections(rows, f.games, f.model, set));
const market = folds.map(f => ({ from: f.games[0].date, ...marketComparison(f.games, lines, f.model, set) })).filter(m => m.n);

function measure(stat) {
  const now = folds.flatMap(f => score(f.games, stat, f.model, set));
  const old = folds.flatMap(f => score(f.oldGames, stat, f.oldModel, before, { drift: false }));
  const { brier, skillVsBaseRate, mae } = summary(old);
  return { ...summary(now), previous: { model: 'nba-props@1.1.0', brier, skillVsBaseRate, mae },
    gainOverPrevious: dayBootstrap(now.map((r, i) => ({ date: r.date, gain: old[i].brier - r.brier })), r => r.gain) };
}
const evaluation = {
  model: `nba-props@${VERSION}`, evaluatedAt: new Date().toISOString().slice(0, 10), cuts,
  protocol: 'Cada partido se predice solo con partidos anteriores, con un modelo reentrenado al comienzo de cada mes.',
  line: 'Línea de referencia propia: mediana de los 10 partidos previos ajustada a ,5. No es la línea de las casas.',
  dataset: { source: 'stats.nba.com (box score oficial) vía public.nba_model_rows, solo partidos completos', rows: rows.length, players: new Set(tested.map(e => e.player)).size, population: 'Jugadores con al menos 10 partidos previos y 12 minutos de media en los últimos 5.' },
  test: { from: tested[0].date, to: tested.at(-1).date, n: tested.length, stats: Object.fromEntries(MODEL_STATS.map(s => [s, measure(s)])),
    signals: { rulesOnly: describeSelection(picks.flatMap(p => p.rulesOnly)), rulesAndModel: describeSelection(picks.flatMap(p => p.rulesAndModel)) } },
  market,
  limitations: [
    'La línea de referencia es más fácil que la del mercado: los aciertos contra ella no miden ventaja frente a las casas ni rentabilidad.',
    'El modelo no conoce lesiones ni alineaciones confirmadas: solo sabe quién faltó en el último partido.',
    'La corrección por ritmo reciente se eligió viendo partidos de esta temporada: parte de su mejora puede ser optimista.',
    'Los coeficientes publicados se reajustan con todos los partidos disponibles; las métricas corresponden a los ajustes previos a cada mes.'
  ]
};
console.log(JSON.stringify(evaluation, null, 1));
if (flags.includes('--write')) {
  const { writeModel } = await import('./lib/write-model.mjs');
  writeModel('nba-props', VERSION, { version: VERSION, trainedAt: evaluation.evaluatedAt, trainedThrough: set.at(-1).date, stats: train(set) }, evaluation);
}
