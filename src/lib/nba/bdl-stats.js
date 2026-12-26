// balldontlie player statistics and injuries → the rows this app stores and shows. Pure.
import { playerKey } from '$lib/product/teams.js';

/** balldontlie's team ids, in order. */
const IDS = { ATL: 1, BOS: 2, BKN: 3, CHA: 4, CHI: 5, CLE: 6, DAL: 7, DEN: 8, DET: 9, GSW: 10, HOU: 11, IND: 12, LAC: 13, LAL: 14, MEM: 15, MIA: 16, MIL: 17, MIN: 18, NOP: 19, NYK: 20, OKC: 21, ORL: 22, PHI: 23, PHX: 24, POR: 25, SAC: 26, SAS: 27, TOR: 28, UTA: 29, WAS: 30 };
const CODES = Object.keys(IDS);
export const teamCode = (team, id) => (CODES.includes(team?.abbreviation) ? team.abbreviation : CODES[(team?.id ?? id) - 1] ?? null);

export const fullName = p => [p?.first_name, p?.last_name].map(s => String(s ?? '').trim()).filter(Boolean).join(' ');

/** "31", "31:42" or "PT31M42.00S" → whole minutes, as stats.nba.com gives them; null when unreadable. */
export function minutes(value) {
  const s = String(value ?? '').trim();
  if (!s) return 0;
  const m = s.match(/^(\d{1,2})(?::(\d{2}))?(?:\.\d+)?$/) || s.match(/^PT(\d{1,2})M(?:(\d{2})(?:\.\d+)?S)?$/);
  return m ? Math.round(Number(m[1]) + Number(m[2] || 0) / 60) : null;
}

const STATS = { pts: 'pts', reb: 'reb', ast: 'ast', fg3m: 'fg3m', fg3a: 'fg3a', fgm: 'fgm', fga: 'fga', ftm: 'ftm', fta: 'fta', oreb: 'oreb', dreb: 'dreb', stl: 'stl', blk: 'blk', tov: 'turnover', pf: 'pf' };

/** One provider stat → { bdlId, name, position, team, minutes, …stats }; null when its player or team is unknown. */
export function playerLine(s) {
  const name = fullName(s?.player), team = teamCode(s?.team, s?.player?.team_id);
  if (!Number.isSafeInteger(s?.player?.id) || !name || !team) return null;
  const line = { bdlId: s.player.id, name, position: s.player.position || null, team, minutes: minutes(s.min), plus_minus: Number.isInteger(s.plus_minus) ? s.plus_minus : null };
  // A missing statistic stays missing: it is never a zero.
  for (const [ours, theirs] of Object.entries(STATS)) line[ours] = Number.isInteger(s[theirs]) ? s[theirs] : null;
  return line;
}

/** The provider lists some players who did not take the court with everything at zero. */
export const tookTheCourt = p => p.minutes > 0 || !!p.plus_minus || Object.keys(STATS).some(k => p[k] > 0);

/** True when both teams are whole: five men for 48 minutes and points that add up to the final score. */
export function completeBox(lines, { home, visitor, home_pts, visitor_pts }) {
  return [[home, home_pts], [visitor, visitor_pts]].every(([team, pts]) => {
    const own = lines.filter(p => p.team === team);
    return own.reduce((s, p) => s + (p.minutes || 0), 0) >= 235 && own.reduce((s, p) => s + (p.pts || 0), 0) === pts;
  }) && lines.every(p => p.team === home || p.team === visitor);
}

/**
 * Lines of a finished game → rows of nba_player_games (still without player_id).
 * @param {{ game_id: number, season: string, game_date: string, home: string, visitor: string, home_pts: number, visitor_pts: number }} result
 */
export function toRows(lines, result, { gameId, seasonType }) {
  return lines.filter(tookTheCourt).map(({ bdlId, name, position: _, team, ...stats }) => {
    const isHome = team === result.home;
    return { bdlId, game_id: gameId, season: result.season, season_type: seasonType, game_date: result.game_date, player_name: name, team,
      opponent: isHome ? result.visitor : result.home, is_home: isHome, won: isHome === result.home_pts > result.visitor_pts, ...stats };
  });
}

/** Ten digits like the NBA's, starting with 9 so it can never be one of them. */
export const ownGameId = id => (Number.isSafeInteger(id) && id > 0 && id < 1e9 ? `9${String(id).padStart(9, '0')}` : null);

/**
 * Which known player each provider player is.
 * @param {{ bdlId: number, name: string, team: string|null }[]} players
 * @param {{ player_id: number, player_name: string, team: string|null }[]} known
 * @returns {Map<number, { player_id: number, method: 'name'|'similar' }>} players nobody matches are left out
 */
export function matchPlayers(players, known) {
  const byName = new Map(), byInitial = new Map(), out = new Map();
  const push = (map, key, v) => map.set(key, [...(map.get(key) || []), v]);
  // "Nic Claxton" and "Nicolas Claxton": same surname, initial and team, and only one like that.
  const initial = (name, team) => { const k = playerKey(name).split(' '); return `${team}:${k[0]?.[0]}:${k.at(-1)}`; };
  for (const p of known) { push(byName, playerKey(p.player_name), p); if (p.team) push(byInitial, initial(p.player_name, p.team), p); }
  const taken = new Set();
  for (const p of players) {
    const same = byName.get(playerKey(p.name)) || [];
    const hit = same.length === 1 ? same[0] : same.filter(k => k.team && k.team === p.team).length === 1 ? same.find(k => k.team === p.team) : null;
    if (hit) { out.set(p.bdlId, { player_id: hit.player_id, method: 'name' }); taken.add(hit.player_id); }
  }
  for (const p of players) {
    if (out.has(p.bdlId) || !p.team) continue;
    const key = initial(p.name, p.team), near = byInitial.get(key) || [];
    const rivals = players.filter(x => x.team && !out.has(x.bdlId) && initial(x.name, x.team) === key);
    if (near.length === 1 && rivals.length === 1 && !taken.has(near[0].player_id)) { out.set(p.bdlId, { player_id: near[0].player_id, method: 'similar' }); taken.add(near[0].player_id); }
  }
  return out;
}

const COMPARED = [...Object.keys(STATS)];
/**
 * Two versions of the same games, ours and the provider's, player by player.
 * @returns {{ players: number, wrong: number, examples: string[] }}
 */
export function compareBoxes(stored, lines) {
  const theirs = new Map(lines.map(l => [l.player_id, l])), examples = [];
  let wrong = 0;
  const note = text => { wrong++; if (examples.length < 12) examples.push(text); };
  for (const r of stored) {
    const l = theirs.get(r.player_id);
    theirs.delete(r.player_id);
    // Seconds on court can round to a line of zeros that the other source leaves out.
    if (!l) { if (Number(r.minutes) > 0) note(`${r.player_name}: missing`); continue; }
    const off = COMPARED.filter(k => Number(r[k]) !== l[k]);
    if (Math.abs(Number(r.minutes) - l.minutes) > 1) off.push('minutes');
    if (off.length) note(`${r.player_name}: ${off.map(k => `${k} ${Number(r[k])}/${l[k]}`).join(', ')}`);
  }
  for (const l of theirs.values()) if (l.minutes > 0) note(`${l.player_name}: extra`);
  return { players: stored.length, wrong, examples };
}

const KINDS = [[/^out\b|suspen|inactive/i, 'out'], [/doubtful/i, 'doubtful'], [/questionable|day.to.day|game.time/i, 'questionable'], [/probable/i, 'probable']];
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** "Dec 28" or "2026-12-28" → the nearest such day to `today`; null when it is something else. */
export function returnDay(text, today) {
  const s = String(text ?? '').trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const m = s.match(/^([A-Za-z]{3})[a-z]*\.? (\d{1,2})$/), month = m ? MONTHS.indexOf(m[1].toLowerCase()) : -1;
  if (month < 0) return null;
  const at = y => Date.UTC(y, month, Number(m[2]), 12), now = Date.parse(`${today}T12:00:00Z`), year = Number(today.slice(0, 4));
  const best = [year - 1, year, year + 1].map(at).sort((a, b) => Math.abs(a - now) - Math.abs(b - now))[0];
  const date = new Date(best);
  return date.getUTCDate() === Number(m[2]) ? date.toISOString().slice(0, 10) : null;
}

/** One provider injury → what the app keeps; null when it does not say who or how. */
export function toInjury(raw, today) {
  const name = fullName(raw?.player), status = String(raw?.status ?? '').trim().slice(0, 40);
  if (!Number.isSafeInteger(raw?.player?.id) || !name || !status) return null;
  return { bdlId: raw.player.id, name, team: teamCode(raw.player.team, raw.player.team_id), status, kind: KINDS.find(([re]) => re.test(status))?.[1] ?? 'other',
    returnDay: returnDay(raw.return_date, today), returnText: raw.return_date ? String(raw.return_date).slice(0, 40) : null, description: raw.description ? String(raw.description).slice(0, 2000) : null };
}
