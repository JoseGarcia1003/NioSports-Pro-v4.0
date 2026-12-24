// NBA trends computed from official box scores and final results. Pure functions:
// they describe what happened, compare it with the same player or team outside
// the condition, and keep every game so the reader can check it.
import { mean, spread, tTest, tCritical, qValues, shrink, strengthOf } from '$lib/trends/contract.js';

export const TREND_STATS = Object.freeze({ points: 'pts', rebounds: 'reb', assists: 'ast', threes: 'fg3m' });
/** Smallest sample worth listing: below it there is no pattern, only an anecdote. */
export const MIN_MEETINGS = 3;
export const MIN_ABSENCES = 3;
const MIN_REFERENCE = 8;      // games outside the condition, per season
const MIN_ROTATION = 15;      // minutes per game
const FULL_MINUTES = 235;     // 5 players × 48 min, with rounding
const HOME_EDGE = 1.5;        // points; measured in trend-evidence.json (homeEdge)

const PLAYER = ['gameId', 'date', 'team', 'opponent', 'home', 'minutes', 'pts', 'reb', 'ast', 'fg3m', 'season'];
const TEAM = ['gameId', 'date', 'opponent', 'home', 'pts', 'minutes', 'season'];
const named = (keys, tuple) => Object.fromEntries(keys.map((k, i) => [k, tuple[i]]));
const byDate = (a, b) => b.date.localeCompare(a.date);
const groupBy = (list, key) => { const m = new Map(); for (const x of list) (m.get(key(x)) || m.set(key(x), []).get(key(x))).push(x); return m; };

/**
 * Turns stored rows into games ready to compare. A box score sent while the game
 * was being played is left out: its minutes are short or its points differ from
 * the final result.
 */
export function prepare({ players = [], teams = [], results = [] }) {
  const final = new Map();
  for (const r of results) { final.set(`${r.game_date}:${r.home}`, r.home_pts); final.set(`${r.game_date}:${r.visitor}`, r.visitor_pts); }
  const rows = teams.flatMap(t => t.games.map(g => { const x = named(TEAM, g); return { ...x, team: t.team, pts: Number(x.pts), minutes: Number(x.minutes) }; }));
  const sides = groupBy(rows, r => r.gameId);
  const partial = new Set();
  for (const [id, pair] of sides) {
    if (pair.length !== 2 || pair.some(r => r.minutes < FULL_MINUTES || (final.has(`${r.date}:${r.team}`) && final.get(`${r.date}:${r.team}`) !== r.pts))) partial.add(id);
  }
  const games = rows.filter(r => !partial.has(r.gameId)).map(r => ({ ...r, margin: r.pts - sides.get(r.gameId).find(x => x.team !== r.team).pts }));
  // Margin once the rival's level and the venue are discounted: losing by 5 away
  // to the leader is not the same as losing by 5 at home to the last.
  const level = new Map([...groupBy(games, g => `${g.team}:${g.season}`)].map(([k, list]) => [k, mean(list.map(g => g.margin))]));
  for (const g of games) g.fair = g.margin + (level.get(`${g.opponent}:${g.season}`) ?? 0) + (g.home ? -HOME_EDGE : HOME_EDGE);
  const byTeam = groupBy(games.sort(byDate), g => g.team);
  return {
    partial: partial.size,
    teams: byTeam,
    players: players.map(p => ({ id: p.player_id, name: p.player_name, team: p.team,
      games: p.games.map(g => { const x = named(PLAYER, g); return { ...x, minutes: Number(x.minutes) }; }).filter(g => !partial.has(g.gameId)).sort(byDate) }))
  };
}

/**
 * Compares the games inside a condition with the subject's other games of the
 * same season, so a change of role between seasons is not mistaken for a trend.
 */
export function compare(inside, outside, value, minReference = MIN_REFERENCE) {
  const reference = groupBy(outside, g => g.season);
  const used = inside.filter(g => (reference.get(g.season)?.length ?? 0) >= minReference);
  if (!used.length) return null;
  const seasons = [...new Set(used.map(g => g.season))];
  const level = new Map(seasons.map(s => [s, mean(reference.get(s).map(value))]));
  const gaps = used.map(g => value(g) - level.get(g.season));
  const others = seasons.flatMap(s => reference.get(s));
  const n = used.length, m = others.length, gap = mean(gaps);
  const df = n + m - seasons.length - 1;
  const ss = spread(gaps) + seasons.reduce((s, k) => s + spread(reference.get(k).map(value)), 0);
  const error = Math.sqrt((ss / df) * (1 / n + 1 / m));
  const wide = tCritical(df) * error;
  return { used, others, n, m, gap, value: mean(used.map(value)), reference: mean(used.map(g => level.get(g.season))),
    interval: [gap - wide, gap + wide], p: error > 0 ? tTest(gap / error, df) : 1 };
}

const average = (games, key) => mean(games.map(g => g[key]));

function record({ kind, subject, opponent = null, metric, condition, conditionKey, result, baselineKey, evidence, textKey, params, k, hits = null }) {
  const dates = result.used.map(g => g.date).sort();
  return {
    id: `nba:${kind}:${subject.id}:${metric}:${conditionKey}`, sport: 'nba', kind, subject, opponent, eventId: null, metric, condition,
    sample: { n: result.n, hits, from: dates[0], to: dates.at(-1) },
    value: result.value, baseline: { value: result.reference, n: result.m, key: baselineKey },
    adjusted: result.reference + shrink(result.gap, result.n, k), interval: result.interval, p: result.p,
    evidence, textKey, params
  };
}

/** Adds q, the number of comparisons and the label to a finished search. */
export function grade(trends, repeats, { asOf, provenance }) {
  const qs = qValues(trends.map(t => t.p));
  return trends.map(({ p, ...t }, i) => ({ ...t, q: qs[i], tests: trends.length, strength: strengthOf({ q: qs[i], n: t.sample.n, repeats }), asOf, provenance }));
}

/** Every rotation player of a team against one rival. */
export function vsOpponent(player, opponent, evidence) {
  const recent = player.games.filter(g => g.season === player.games[0]?.season);
  if (!recent.length || average(recent, 'minutes') < MIN_ROTATION) return [];
  const inside = player.games.filter(g => g.opponent === opponent), outside = player.games.filter(g => g.opponent !== opponent);
  return Object.entries(TREND_STATS).flatMap(([metric, key]) => {
    const r = compare(inside, outside, g => g[key]);
    if (!r || r.n < MIN_MEETINGS) return [];
    return [record({
      kind: 'vs_opponent', subject: { type: 'player', id: player.id, name: player.name, team: player.team }, opponent: { id: opponent, name: opponent },
      metric, condition: { opponent }, conditionKey: opponent, result: r, baselineKey: 'same_player_other_rivals', hits: r.used.filter(g => g[key] > r.reference).length,
      k: evidence?.repeats ? evidence.k : null, textKey: 'trend.vs_opponent', params: { minutes: average(r.used, 'minutes'), usualMinutes: average(r.others, 'minutes') },
      evidence: r.used.map(g => ({ eventId: g.gameId, date: g.date, opponent: g.opponent, home: g.home, team: g.team, minutes: g.minutes, value: g[key] }))
    })];
  });
}

/**
 * Games a player missed with his current team. Counts only while he was on it:
 * from his first game of the season, or from the opening day if he already
 * played for the same team the season before.
 */
export function absences(player, teamGames) {
  const own = player.games.filter(g => g.team === player.team), played = new Set(own.map(g => g.gameId));
  const seasons = groupBy(own, g => g.season);
  const previous = s => `${Number(s.slice(0, 4)) - 1}-${s.slice(2, 4)}`;
  const inside = [], outside = [];
  for (const [season, list] of seasons) {
    const carried = seasons.has(previous(season)), first = list.at(-1).date;
    // Traded away and back is not possible to date from box scores: stop at his
    // last game when he played for someone else later that season.
    const later = player.games.some(g => g.season === season && g.team !== player.team && g.date > first);
    for (const g of teamGames) {
      if (g.season !== season || (!carried && g.date < first) || (later && g.date > list[0].date)) continue;
      (played.has(g.gameId) ? outside : inside).push(g);
    }
  }
  return { missed: inside, played: outside };
}

/** The players a team leans on: most points per game among those with a big role. */
export function keyPlayers(players, team, limit = 5) {
  return players.filter(p => p.team === team && p.games.length).map(p => {
    const now = p.games.filter(g => g.season === p.games[0].season && g.team === team);
    return { player: p, games: now.length, pts: average(now, 'pts') ?? 0, minutes: average(now, 'minutes') ?? 0 };
  }).filter(x => x.minutes >= 24 && x.games >= 5).sort((a, b) => b.pts - a.pts).slice(0, limit);
}

/** How the team did in the games a key player missed. */
export function absenceTeam(player, teamGames, evidence) {
  const { missed, played } = absences(player, teamGames);
  const r = compare(missed, played, g => g.fair);
  if (!r || r.n < MIN_ABSENCES) return null;
  const won = list => list.filter(g => g.margin > 0).length;
  return record({
    kind: 'absence_team', subject: { type: 'team', id: player.team, name: player.team }, metric: 'margin', condition: { absent: [player.id] }, conditionKey: `without-${player.id}`,
    result: r, baselineKey: 'same_team_with_player', hits: won(r.used), k: evidence?.repeats ? evidence.k : null, textKey: 'trend.absence_team',
    params: { absent: player.name, wins: won(r.used), losses: r.n - won(r.used), winsWith: won(r.others), lossesWith: r.m - won(r.others), margin: average(r.used, 'margin'), marginWith: average(r.others, 'margin') },
    evidence: r.used.map(g => ({ eventId: g.gameId, date: g.date, opponent: g.opponent, home: g.home, value: g.margin }))
  });
}

/** What each teammate did in the games a key player missed. */
export function absencePlayers(player, mates, teamGames, evidence) {
  const { missed, played } = absences(player, teamGames);
  const without = new Set(missed.map(g => g.gameId)), withHim = new Set(played.map(g => g.gameId));
  if (without.size < MIN_ABSENCES) return [];
  return mates.filter(m => m.id !== player.id && m.team === player.team).flatMap(mate => {
    const own = mate.games.filter(g => g.team === player.team), inside = own.filter(g => without.has(g.gameId)), outside = own.filter(g => withHim.has(g.gameId));
    const minutes = compare(inside, outside, g => g.minutes);
    if (!minutes || minutes.n < MIN_ABSENCES || Math.max(minutes.value, minutes.reference) < MIN_ROTATION) return [];
    return ['points', 'rebounds', 'assists'].map(metric => {
      const key = TREND_STATS[metric], r = compare(inside, outside, g => g[key]);
      return record({
        kind: 'absence_player', subject: { type: 'player', id: mate.id, name: mate.name, team: mate.team }, metric, condition: { absent: [player.id] }, conditionKey: `without-${player.id}`,
        result: r, baselineKey: 'same_player_with_teammate', hits: r.used.filter(g => g[key] > r.reference).length, k: evidence?.repeats ? evidence.k : null, textKey: 'trend.absence_player',
        params: { absent: player.name, minutes: minutes.value, usualMinutes: minutes.reference },
        evidence: r.used.map(g => ({ eventId: g.gameId, date: g.date, opponent: g.opponent, home: g.home, minutes: g.minutes, value: g[key] }))
      });
    });
  });
}

/** One side of each final result, newest first, before `day`. */
function sideOf(results, team, day) {
  return results.filter(r => r.game_date < day && (r.home === team || r.visitor === team)).map(r => {
    const home = r.home === team, pts = home ? r.home_pts : r.visitor_pts, opp = home ? r.visitor_pts : r.home_pts;
    return { gameId: String(r.game_id), date: r.game_date, season: r.season, home, opponent: home ? r.visitor : r.home, pts, oppPts: opp, margin: pts - opp, won: pts > opp ? 1 : 0, counts: r.counts, overtime: !!r.overtime };
  }).sort(byDate);
}

/** Last meetings of two teams, told from the side that won more of them. */
export function headToHead(results, { home, visitor, day, limit = 10 }, evidence) {
  const own = sideOf(results, home, day), meetings = own.filter(g => g.opponent === visitor).slice(0, limit);
  if (meetings.length < MIN_MEETINGS) return null;
  const wins = meetings.filter(g => g.won).length;
  const leader = wins * 2 >= meetings.length ? home : visitor, rival = leader === home ? visitor : home;
  const side = leader === home ? own : sideOf(results, visitor, day);
  const inside = side.filter(g => g.opponent === rival).slice(0, limit), oldest = inside.at(-1).season;
  const r = compare(inside, side.filter(g => g.opponent !== rival && g.season >= oldest), g => g.won);
  if (!r || r.n < MIN_MEETINGS) return null;
  const hits = r.used.filter(g => g.won).length;
  return record({
    kind: 'h2h', subject: { type: 'team', id: leader, name: leader }, opponent: { id: rival, name: rival }, metric: 'win', condition: { opponent: rival, last: limit }, conditionKey: `${rival}-last${limit}`,
    result: r, baselineKey: 'same_team_other_rivals', hits, k: evidence?.repeats ? evidence.k : null, textKey: 'trend.h2h',
    params: { wins: hits, losses: r.n - hits, wanted: limit, margin: average(r.used, 'margin'), seasons: new Set(r.used.map(g => g.season)).size, asHome: r.used.filter(g => g.home).length, winsHome: r.used.filter(g => g.home && g.won).length },
    evidence: r.used.map(g => ({ eventId: g.gameId, date: g.date, opponent: g.opponent, home: g.home, pts: g.pts, oppPts: g.oppPts, overtime: g.overtime, season: g.season, value: g.won }))
  });
}

/** A team at tonight's venue against the same team at the other one, this season. */
export function venueSplit(results, { team, isHome, day, season }, evidence) {
  const own = sideOf(results, team, day).filter(g => g.season === season && g.counts);
  const r = compare(own.filter(g => g.home === isHome), own.filter(g => g.home !== isHome), g => g.won, 5);
  if (!r || r.n < 5) return null;
  const hits = r.used.filter(g => g.won).length, otherWins = r.others.filter(g => g.won).length;
  return record({
    kind: 'venue', subject: { type: 'team', id: team, name: team }, metric: 'win', condition: { venue: isHome ? 'home' : 'away' }, conditionKey: isHome ? 'home' : 'away',
    result: r, baselineKey: 'same_team_other_venue', hits, k: evidence?.repeats ? evidence.k : null, textKey: 'trend.venue',
    params: { wins: hits, losses: r.n - hits, otherWins, otherLosses: r.m - otherWins, margin: average(r.used, 'margin'), otherMargin: average(r.others, 'margin') },
    evidence: r.used.map(g => ({ eventId: g.gameId, date: g.date, opponent: g.opponent, home: g.home, pts: g.pts, oppPts: g.oppPts, overtime: g.overtime, value: g.won }))
  });
}

/** Home side's home win rate minus the visitor's road win rate, in points of percentage. */
export const clashGap = (home, visitor) => (home && visitor ? 100 * (home.value - visitor.value) : null);
/** What happened in past games with a similar gap: { from, to, n, homeWins, rate }. */
export const clashHistory = (gap, bands) => (gap == null ? null : (bands || []).find(b => gap >= b.from && gap < b.to) ?? null);

/**
 * Everything known about one matchup, grouped by kind and graded within its own
 * search. `evidence` is trend-evidence.json: how each kind behaved afterwards.
 */
export function matchupTrends({ players, teams, results, home, visitor, day, season, evidence, meta }) {
  const data = prepare({ players, teams, results });
  const kinds = evidence.kinds;
  const rotation = data.players.filter(p => p.games.length);
  const before = p => ({ ...p, games: p.games.filter(g => g.date < day) });
  const list = rotation.map(before).filter(p => p.games.length);
  const vs = list.flatMap(p => vsOpponent(p, p.team === home ? visitor : home, kinds.vs_opponent));
  const h2h = headToHead(results, { home, visitor, day }, kinds.h2h);
  const venue = [venueSplit(results, { team: home, isHome: true, day, season }, kinds.venue), venueSplit(results, { team: visitor, isHome: false, day, season }, kinds.venue)];
  const absent = [visitor, home].flatMap(team => {
    const games = (data.teams.get(team) || []).filter(g => g.date < day);
    return keyPlayers(list, team).map(({ player, pts, minutes }) => ({
      team, player: { id: player.id, name: player.name, pts, minutes }, missed: absences(player, games).missed.length,
      missedLast: games.length > 0 && !player.games.some(g => g.gameId === games[0].gameId), lastTeamGame: games[0]?.date ?? null,
      onTeam: absenceTeam(player, games, kinds.absence_team), onMates: absencePlayers(player, list, games, kinds.absence_player)
    }));
  });
  const finish = (items, kind) => grade(items, kinds[kind].repeats, meta);
  // One correction per kind and matchup, over everything that was compared.
  const teamSide = finish(absent.map(a => a.onTeam).filter(Boolean), 'absence_team'), mates = finish(absent.flatMap(a => a.onMates), 'absence_player');
  const within = t => t.condition.absent[0];
  return {
    partial: data.partial,
    // Every stored meeting, even when they are too few to be called a trend.
    meetings: sideOf(results, home, day).filter(g => g.opponent === visitor).slice(0, 10).map(g => ({ date: g.date, season: g.season, home: g.home ? home : visitor, homePts: g.home ? g.pts : g.oppPts, visitorPts: g.home ? g.oppPts : g.pts, overtime: g.overtime })),
    vsOpponent: finish(vs, 'vs_opponent'),
    h2h: finish([h2h].filter(Boolean), 'h2h')[0] ?? null,
    venue: { home: finish([venue[0]].filter(Boolean), 'venue')[0] ?? null, visitor: finish([venue[1]].filter(Boolean), 'venue')[0] ?? null,
      gap: clashGap(...venue), history: clashHistory(clashGap(...venue), evidence.clash?.bands) },
    absences: absent.map(a => ({ ...a, onTeam: teamSide.find(t => within(t) === a.player.id) ?? null, onMates: mates.filter(t => within(t) === a.player.id) }))
  };
}
