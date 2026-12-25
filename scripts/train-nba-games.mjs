#!/usr/bin/env node
// Trains and evaluates the NBA games model. Input: a JSON array of rows of
// public.nba_results (game_date, season, home, visitor, home_pts, visitor_pts,
// home_periods, visitor_periods, counts).
//   node scripts/train-nba-games.mjs results.json --cut 2026-10-01 [--write]
// Games from the cut on are forecast with coefficients fitted on earlier games
// only. With --write, the published coefficients are refitted on every game.
import './lib/register-lib.mjs';
import { readFileSync } from 'node:fs';
const { PERIOD_KEYS, toGameRow } = await import('../src/lib/models/nba-games-model.js');
const { gameExamples, trainGames, scoreMarket, summariseMarket, winnerSummary } = await import('./lib/nba-games-backtest.mjs');

const VERSION = '1.0.0';
// The ratings need some weeks of results before they mean anything.
const WARMUP_DAYS = 40;
const [file, ...flags] = process.argv.slice(2);
const cut = flags.includes('--cut') ? flags[flags.indexOf('--cut') + 1] : null;
if (!file || !cut) { console.error('usage: train-nba-games.mjs results.json --cut YYYY-MM-DD [--write]'); process.exit(2); }
const games = JSON.parse(readFileSync(file, 'utf8')).map(r => ({ ...toGameRow(r), counts: r.counts })).sort((a, b) => a.date.localeCompare(b.date));
const start = new Date(Date.parse(games[0].date) + WARMUP_DAYS * 86400e3).toISOString().slice(0, 10);
const set = gameExamples(games).filter(e => e.date >= start), earlier = set.filter(e => e.date < cut), tested = set.filter(e => e.date >= cut);
const coefficients = trainGames(earlier);
const markets = Object.fromEntries(PERIOD_KEYS.map(k => [k, Object.fromEntries(['margin', 'total', 'home', 'visitor'].map(m => [m, summariseMarket(scoreMarket(tested, k, m, coefficients))]))]));
const evaluation = {
  model: `nba-games@${VERSION}`, evaluatedAt: new Date().toISOString().slice(0, 10), cuts: [cut],
  protocol: 'Cada partido se predice solo con partidos anteriores. El método se fijó con partidos de 2021-22 a 2024-25 y los coeficientes, con partidos anteriores a esta temporada.',
  dataset: { source: 'public.nba_results (balldontlie)', trainedOn: earlier.length },
  test: { from: tested[0].date, to: tested.at(-1).date, n: tested.length, winner: winnerSummary(tested, coefficients), markets },
  limitations: [
    'El modelo no conoce lesiones ni alineaciones: solo resultados y calendario.',
    'Aún no se ha comparado con las líneas de las casas: no demuestra ventaja frente a ellas ni rentabilidad.'
  ]
};
console.log(JSON.stringify(evaluation, null, 1));
if (flags.includes('--write')) {
  const { writeModel } = await import('./lib/write-model.mjs');
  writeModel('nba-games', VERSION, { version: VERSION, trainedAt: evaluation.evaluatedAt, trainedThrough: games.at(-1).date, periods: trainGames(set) }, evaluation);
}
