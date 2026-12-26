// One game by its provider id: the shared schedule while it is on it (yesterday,
// today, tomorrow) and the stored final result afterwards, so its address keeps
// working. Finished games bring the box score of both teams; with the ALL-STAR plan
// it is also there while they are played, and the injury report before they start.
import { TEAMS } from '$lib/nba/season.js';
import { liveBox, liveLines } from './nba-box.js';
import { injuriesOf, loadInjuries } from './nba-injuries.js';
import { nbaSchedule } from './nba-schedule.js';
import { dayFor } from './nba-props.js';

const team = code => ({ abbreviation: code, full_name: TEAMS[code]?.[2] ?? code, name: (TEAMS[code]?.[2] ?? code).split(' ').pop(), conference: TEAMS[code]?.[0] === 'E' ? 'East' : 'West' });
const quarters = (side, list) => Object.fromEntries((list || []).map((v, i) => [`${side}_q${i + 1}`, v]));

/** nba_results row → the shape of a provider game. */
export function storedGame(r) {
  return {
    id: Number(r.game_id), date: r.game_date, datetime: r.tipoff ?? null, status: 'Final', status_state: 'final', period: r.overtime ? 5 : 4,
    home_team: team(r.home), visitor_team: team(r.visitor), home_team_score: r.home_pts, visitor_team_score: r.visitor_pts,
    ...quarters('home', r.home_periods), ...quarters('visitor', r.visitor_periods)
  };
}

const BOX = 'player_id, player_name, team, minutes, pts, reb, ast, fgm, fga, fg3m, fg3a, stl, blk, tov, plus_minus, source';
async function boxScore(db, day, home, visitor) {
  const { data, error } = await db.from('nba_complete_player_games').select(BOX).eq('game_date', day).in('team', [home, visitor]).order('minutes', { ascending: false });
  if (error || !data?.length) return null;
  const side = code => data.filter(p => p.team === code).map(({ player_id, player_name, team: _, minutes, plus_minus, source: __, ...p }) => ({ id: player_id, name: player_name, min: Number(minutes), pm: plus_minus, ...p }));
  const box = { home: side(home), visitor: side(visitor), source: data[0].source ?? 'stats.nba.com' };
  return box.home.length && box.visitor.length ? box : null;
}

/** @returns {Promise<{ game: any, day: string, offset: number | null, box: any, fetchedAt: string | null } | null>} null when nobody knows that id */
export async function loadGame(db, apiKey, id, now = Date.now()) {
  const offsets = [0, 1, -1];
  const days = await Promise.all(offsets.map(o => nbaSchedule(db, dayFor(o, now), apiKey, { now }).catch(() => null)));
  let found = null;
  offsets.forEach((offset, i) => {
    const game = days[i]?.games.find(g => Number(g.id) === id);
    if (game) found = { game, day: dayFor(offset, now), offset, fetchedAt: days[i].fetchedAt };
  });
  if (!found) {
    const { data, error } = await db.from('nba_results').select('game_id, game_date, tipoff, home, visitor, home_pts, visitor_pts, home_periods, visitor_periods, overtime').eq('game_id', id).maybeSingle();
    if (data) found = { game: storedGame(data), day: data.game_date, offset: null, fetchedAt: null };
    // A failing source is not the same as a game that does not exist.
    else if (error || days.some(d => !d)) throw new Error('game_unavailable');
    else return null;
  }
  const final = /final/i.test(String(found.game.status_state || found.game.status || ''));
  const home = found.game.home_team.abbreviation, visitor = found.game.visitor_team.abbreviation;
  // The report describes today: it says nothing about a game already played.
  const [stored, report] = await Promise.all([final ? boxScore(db, found.day, home, visitor) : null,
    !final && found.offset >= 0 && found.offset != null ? loadInjuries(db, apiKey, { now }) : null]);
  const live = !stored && found.offset != null ? await liveLines(db, apiKey, found.game, { now }) : null;
  return { ...found, box: stored ?? (live && liveBox(live, home, visitor)), injuries: injuriesOf(report, [visitor, home]) };
}
