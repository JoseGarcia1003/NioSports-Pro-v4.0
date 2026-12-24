// One football matchup: estimate, meetings, splits and what happens when a key
// player does not start. Pure functions over the league replay.
import { clubMatches, predictFootball } from './league.js';
import { buildTrend, gradeAll, latest } from '../trend-record.js';

const tally = l => [l.filter(g => g.gf > g.ga).length, l.filter(g => g.gf === g.ga).length, l.filter(g => g.gf < g.ga).length];
const mean = l => (l.length ? l.reduce((s, x) => s + x, 0) / l.length : null);
/** Goals of one club: for, against, over 2.5, both score, clean sheets. */
export function goalProfile(list) {
  return { n: list.length, record: tally(list), gf: mean(list.map(g => g.gf)), ga: mean(list.map(g => g.ga)), over25: mean(list.map(g => (g.total > 2.5 ? 1 : 0))), both: mean(list.map(g => g.both)), clean: mean(list.map(g => (g.ga === 0 ? 1 : 0))), ppg: mean(list.map(g => g.points)) };
}

const lineup = (squads, club) => squads?.squads[club] ?? null;
/** Players of a club with starts, minutes and goals in the season with line-ups. */
export function squadLines(squads, club) {
  return Object.entries(lineup(squads, club) ?? {}).map(([name, l]) => ({ name, club, games: l.length, starts: l.filter(g => g[1] === 0).length, minutes: l.reduce((s, g) => s + g[2] - g[1], 0), goals: l.reduce((s, g) => s + g[3], 0), penalties: l.reduce((s, g) => s + g[4], 0) }));
}

/** Matches a top scorer did not start, against those he started, while he was in the squad. */
function absences(squads, club, own, name, kinds, meta) {
  const players = lineup(squads, club);
  const key = m => `${m[0]}|${m[1]}|${m[2]}`, at = new Map(squads.matches.map((m, i) => [i, m]));
  const byKey = new Map(own.map(g => [`${g.date.replaceAll('-', '')}|${g.home ? club : g.opponent}|${g.home ? g.opponent : club}`, g]));
  const game = i => byKey.get(key(at.get(i)));
  const calendar = squads.matches.flatMap((m, i) => (m[1] === club || m[2] === club ? [i] : []));
  return name.map(star => {
    const l = players[star], starts = new Set(l.filter(g => g[1] === 0).map(g => g[0])), span = calendar.filter(i => i >= l[0][0] && i <= l.at(-1)[0]);
    const without = span.filter(i => !starts.has(i)), withHim = span.filter(i => starts.has(i));
    const games = ids => ids.map(game).filter(Boolean);
    const team = buildTrend({ sport: 'football', kind: 'absence_team', subject: { type: 'team', id: club, name: club }, metric: 'points_per_match', condition: { absent: star }, inside: games(without), outside: games(withHim), value: g => g.points, evidence: kinds.absence_team,
      baselineKey: 'same_team_with_player', textKey: 'football.absence_team', params: { absent: star, record: tally(games(without)).join('-'), recordWith: tally(games(withHim)).join('-') } });
    const mates = name.filter(n => n !== star).map(mate => {
      const goals = new Map(players[mate].filter(g => g[1] === 0).map(g => [g[0], g[3]])), list = ids => ids.filter(i => goals.has(i)).map(i => ({ ...game(i), goals: goals.get(i), score: null })).filter(g => g.date);
      return buildTrend({ sport: 'football', kind: 'absence_player', subject: { type: 'player', id: mate, name: mate, team: club }, metric: 'goals', condition: { absent: star }, inside: list(without), outside: list(withHim), value: g => g.goals, evidence: kinds.absence_player, baselineKey: 'same_player_with_teammate', textKey: 'football.absence_player', params: { absent: star } });
    });
    return { name: star, starts: starts.size, missed: without.length, goals: l.reduce((s, g) => s + g[3], 0), team: gradeAll([team], kinds.absence_team, meta)[0] ?? null, mates: gradeAll(mates, kinds.absence_player, meta) };
  });
}

export function footballMatchup({ league, state, matches, home, away, squads = null, evidence, meta, names }) {
  const kinds = evidence.kinds, side = { [home]: clubMatches(matches, home), [away]: clubMatches(matches, away) };
  const club = id => ({ type: 'team', id, name: names[id] }), label = g => ({ ...g, opponentName: names[g.opponent] });
  const seen = latest(side[home].filter(g => g.opponent === away), 10), won = tally(seen), leader = won[0] >= won[2] ? home : away, rival = leader === home ? away : home;
  const winOf = g => g.won, first = seen.at(-1)?.season ?? league.season;
  const h2h = gradeAll([buildTrend({ sport: 'football', kind: 'h2h', subject: club(leader), opponent: club(rival), metric: 'win', condition: { opponent: rival, last: 10 }, inside: latest(side[leader].filter(g => g.opponent === rival), 10).map(label), outside: side[leader].filter(g => g.opponent !== rival && g.season >= first), value: winOf, evidence: kinds.h2h, baselineKey: 'same_team_other_rivals', textKey: 'football.h2h', params: { wins: Math.max(won[0], won[2]), even: won[0] === won[2] } })], kinds.h2h, meta)[0] ?? null;
  // One reference for everything: the last 50 league matches, not one season.
  const recent = id => side[id].slice(0, 50).map(g => ({ ...label(g), season: 0 }));
  const split = (id, kind, condition, test, textKey) => { const l = recent(id), a = l.filter(test), b = l.filter(g => !test(g)); return buildTrend({ sport: 'football', kind, subject: club(id), metric: 'win', condition, inside: a, outside: b, value: winOf, evidence: kinds[kind], baselineKey: 'same_team_other_games', textKey, min: 8, params: { record: tally(a).join('-'), other: tally(b).join('-') } }); };
  const venue = gradeAll([split(home, 'venue', { venue: 'home' }, g => g.home, 'football.venue.home'), split(away, 'venue', { venue: 'away' }, g => !g.home, 'football.venue.away')], kinds.venue, meta);
  const form = gradeAll([home, away].map(id => { const last = new Set(side[id].slice(0, 10).map(g => g.i)); return split(id, 'form', { last: 10 }, g => last.has(g.i), 'football.form'); }), kinds.form, meta);
  const goals = [home, away].map(id => { const here = side[id].filter(g => g.home === (id === home)).slice(0, 19); return { id, all: goalProfile(side[id].slice(0, 38)), here: goalProfile(here) }; });
  const absent = !squads ? [] : [home, away].flatMap(id => {
    if (!lineup(squads, id)) return [];
    const top = squadLines(squads, id).filter(p => p.starts >= 12 && p.goals > 0).sort((a, b) => b.goals - a.goals || b.minutes - a.minutes).slice(0, 3).map(p => p.name);
    return absences(squads, id, side[id].map(label), top, kinds, meta).map(a => ({ ...a, club: id }));
  });
  return { home, away, estimate: predictFootball(state, home, away), h2h, venue, form, goals, absences: absent,
    meetings: seen.map(g => ({ date: g.date, home: g.home ? home : away, away: g.home ? away : home, score: g.home ? [g.gf, g.ga] : [g.ga, g.gf] })), recent: Object.fromEntries([home, away].map(id => [id, side[id].slice(0, 5).map(g => ({ date: g.date, opponent: g.opponent, home: g.home, gf: g.gf, ga: g.ga }))])) };
}
