// Collects every season of a league from openfootball checkouts.
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { readFootballTxt } from './openfootball.mjs';
import { clubKey } from '../../src/lib/sports/football/leagues.js';

const PATHS = {
  eng1: s => `england/${s}/1-premierleague`, eng2: s => `england/${s}/2-championship`, esp1: s => `espana/${s}/1-liga`, ita1: s => `italy/${s}/1-seriea`, ger1: s => `deutschland/${s}/1-bundesliga`,
  fra1: s => `europe/france/${s}_fr1`, ned1: s => `europe/netherlands/${s}_nl1`, por1: s => `europe/portugal/${s}_pt1`, bra1: s => `south-america/brazil/${s}_br1`
};
const JSON_ID = { eng1: 'en.1', eng2: 'en.2', esp1: 'es.1', ita1: 'it.1', ger1: 'de.1', fra1: 'fr.1', ned1: 'nl.1', por1: 'pt.1', bra1: 'br.1' };
const EXTRA = /play.?off|final|relegation|promotion/i; // only the league itself counts

function readJson(file) {
  return JSON.parse(readFileSync(file, 'utf8')).matches.map(m => ({ date: m.date, time: m.time?.slice(0, 5) ?? null, round: m.round, home: m.team1, away: m.team2, ft: m.score?.ft ?? null, ht: m.score?.ht ?? null }));
}
/** The most complete copy of one season; full files also bring line-ups. */
export function readSeasonOf(root, league, start) {
  const name = league === 'bra1' ? String(start) : `${start}-${String(start + 1).slice(2)}`;
  const copies = ['-full.txt', '.txt'].map(x => join(root, `${PATHS[league](name)}${x}`)).filter(existsSync).map(f => readFootballTxt(readFileSync(f, 'utf8')));
  const json = join(root, 'football.json', name, `${JSON_ID[league]}.json`);
  if (existsSync(json)) copies.push(readJson(json));
  const played = l => l.filter(m => m.ft).length;
  const best = copies.sort((a, b) => played(b) - played(a))[0];
  const table = (best ?? []).filter(m => !EXTRA.test(m.round ?? '') && m.date).map(m => ({ ...m, season: start, h: clubKey(m.home), a: clubKey(m.away) })).sort((x, y) => x.date.localeCompare(y.date));
  // Some copies append the play-offs without naming the round: they come last.
  const clubs = new Set(table.map(m => m.h)).size;
  return table.slice(0, clubs * (clubs - 1));
}
export const readLeague = (root, league, from = 2016, to = 2026) => { const out = []; for (let y = from; y <= to; y++) out.push(...readSeasonOf(root, league, y)); return out; };
