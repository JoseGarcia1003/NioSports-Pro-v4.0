// One pair of players: estimate, meetings and what each one does on this
// surface, lately, in the last set and in tie-breaks. Pure functions.
import { levelOn, winChance } from '../../models/tennis-elo.js';
import { playerMatches, rates, setPlan } from './tour.js';
import { buildTrend, gradeAll } from '../trend-record.js';

const YEAR = 365 * 86400e3;
/** Matches of the twelve months before a day. */
export const lastYear = (list, asOf, years = 1) => { const from = new Date(Date.parse(asOf) - years * YEAR).toISOString().slice(0, 10); return list.filter(g => g.date >= from); };
const record = l => { const w = l.filter(g => g.won).length; return `${w}-${l.length - w}`; };
const COMMON = 100; // the same reference for every trend: the latest hundred matches

export function tennisDuel({ data, state, matches, a, b, surface, bestOf, evidence, meta }) {
  const kinds = evidence.kinds, side = { [a]: playerMatches(matches, a), [b]: playerMatches(matches, b) }, who = id => ({ type: 'player', id, name: data.players[id].name });
  const label = g => ({ ...g, season: 0, score: g.sets.map(x => x.join('-')).join(' '), opponentName: data.players[g.opponent].name }), recent = id => side[id].slice(0, COMMON).map(label), won = g => g.won;
  const make = (id, kind, condition, inside, outside, extra) => buildTrend({ sport: 'tennis', kind, subject: who(id), metric: 'win', condition, inside, outside, value: won, evidence: kinds[kind], baselineKey: 'same_player_other_games', textKey: `tennis.${kind}`, min: 5, params: { record: record(inside), other: record(outside), ...extra?.params }, ...(extra?.opponent && { opponent: extra.opponent, min: 3 }) });
  const split = (id, kind, condition, test) => { const l = recent(id); return make(id, kind, condition, l.filter(test), l.filter(g => !test(g))); };
  const met = side[a].filter(g => g.opponent === b), aWon = met.filter(g => g.won).length, leader = 2 * aWon >= met.length ? a : b, rival = leader === a ? b : a;
  const seen = side[leader].filter(g => g.opponent === rival).slice(0, 10).map(label);
  const h2h = gradeAll([make(leader, 'h2h', { opponent: rival, last: 10 }, seen, recent(leader).filter(g => g.opponent !== rival), { opponent: who(rival), params: { wins: seen.filter(won).length } })], kinds.h2h, meta)[0] ?? null;
  const both = (kind, condition, test) => gradeAll([a, b].map(id => split(id, kind, condition, test(id))), kinds[kind], meta);
  const ties = gradeAll([a, b].map(id => { const own = recent(id), sets = own.flatMap(g => { let t = 0; return g.sets.map(([x, y]) => { const tie = Math.max(x, y) === 7 && Math.min(x, y) === 6; return { ...g, score: `${x}-${y}`, won: x > y ? 1 : 0, tie, t: t++ }; }); }); return make(id, 'tiebreak', { sets: 'tiebreak' }, sets.filter(s => s.tie), sets.filter(s => !s.tie)); }), kinds.tiebreak, meta);
  const p = winChance(state, { a, b, surface, bestOf, date: meta.asOf });
  return {
    a, b, surface, bestOf, estimate: { a: p, b: 1 - p, ...setPlan(p, bestOf) }, h2h, surfaces: both('surface', { surface }, () => g => g.surface === surface),
    form: both('form', { last: 10 }, id => { const last = new Set(side[id].slice(0, 10).map(g => g.i)); return g => last.has(g.i); }), decider: both('decider', { set: 'last' }, () => g => g.decider), ties,
    meetings: met.map(g => ({ date: g.date, event: g.event, surface: g.surface, round: g.round, won: g.won, sets: g.sets, status: g.status })), wins: [aWon, met.length - aWon],
    players: Object.fromEntries([a, b].map(id => [id, { ...rates(lastYear(side[id], meta.asOf)), levels: Object.fromEntries(['hard', 'clay', 'grass'].map(s => [s, levelOn(state.players[id], s, meta.asOf)])), last: side[id].slice(0, 5).map(g => ({ won: g.won })), on: rates(lastYear(side[id], meta.asOf, 2)).on, since: side[id][0]?.date ?? null, resting: levelOn(state.players[id], surface) - levelOn(state.players[id], surface, meta.asOf) }]))
  };
}
