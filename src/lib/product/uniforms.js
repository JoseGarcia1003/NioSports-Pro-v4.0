// Data behind the player and team artwork. Both are our own drawings: team
// colours, surname and number only, with no league, team or player image.
import jerseys from '$lib/nba/jerseys.json';
import { playerKey, teamColor } from './teams.js';

// [shirt, trim and number]: one shirt per team, in its usual colours.
const SHIRTS = {
  ATL: ['#C8102E', '#FDB927'], BOS: ['#007A33', '#FFFFFF'], BKN: ['#17181C', '#FFFFFF'], CHA: ['#00788C', '#FFFFFF'], CHI: ['#CE1141', '#FFFFFF'],
  CLE: ['#6F263D', '#FFB81C'], DAL: ['#0053BC', '#FFFFFF'], DEN: ['#0E2240', '#FEC524'], DET: ['#1D42BA', '#FFFFFF'], GSW: ['#1D428A', '#FFC72C'],
  HOU: ['#CE1141', '#FFFFFF'], IND: ['#002D62', '#FDBB30'], LAC: ['#0C2340', '#FFFFFF'], LAL: ['#FDB927', '#552583'], MEM: ['#12173F', '#7D9BD0'],
  MIA: ['#98002E', '#FFFFFF'], MIL: ['#00471B', '#EEE1C6'], MIN: ['#0C2340', '#9EA2A2'], NOP: ['#0C2340', '#C9A66B'], NYK: ['#006BB6', '#F58426'],
  OKC: ['#007AC1', '#FFFFFF'], ORL: ['#0077C0', '#FFFFFF'], PHI: ['#006BB6', '#FFFFFF'], PHX: ['#1D1160', '#F9A01B'], POR: ['#1B1C20', '#FFFFFF'],
  SAC: ['#5A2D81', '#FFFFFF'], SAS: ['#17181C', '#C4CED4'], TOR: ['#CE1141', '#FFFFFF'], UTA: ['#3E1F66', '#8FC3EA'], WAS: ['#002B5C', '#FFFFFF']
};

/** { shirt, trim } of a team; neutral graphite when the team is unknown. */
export function uniform(team) {
  const [shirt, trim] = SHIRTS[team] ?? ['#2A303B', '#F3F5F8'];
  return { shirt, trim };
}

/** Panel behind a player: the team colour, never the same as the shirt when that is pale. */
export const backdrop = team => (team === 'LAL' ? '#552583' : teamColor(team));

/** Number the player wears for that team, or null: a missing number is never guessed. */
export function jerseyNumber(name, team) {
  return jerseys.numbers[team]?.[playerKey(name)] ?? null;
}

/** What goes on the back: everything after the first name («Gilgeous-Alexander», «Porter Jr.»). */
export function backName(name) {
  const parts = String(name || '').trim().split(/\s+/);
  return parts.length > 1 ? parts.slice(1).join(' ') : parts[0];
}

const regulars = players => {
  const most = {};
  for (const p of players || []) most[p.team] = Math.max(most[p.team] ?? 0, p.gp);
  return (players || []).filter(p => p.gp * 2 >= most[p.team]);
};
const best = (list, key) => list.filter(p => Number.isFinite(p[key])).sort((a, b) => b[key] - a[key])[0] ?? null;

/** Highest scorer of a team among those who played at least half of its games. */
export const topScorer = (players, team) => best(regulars((players || []).filter(p => p.team === team)), 'pts');

/** Season leader of each statistic, under the same rule. */
export const leaders = (players, keys) => keys.map(key => ({ key, player: best(regulars(players), key) })).filter(x => x.player);
