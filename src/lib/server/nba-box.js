// Player statistics from balldontlie (ALL-STAR plan): live while a game is played
// and stored once it is over, so the box scores no longer need the owner's PC.
// A game is stored whole or not at all, and only when it adds up to the final score.
import { compareBoxes, completeBox, ownGameId, playerLine, tookTheCourt, toRows } from '$lib/nba/bdl-stats.js';
import { standingRows } from '$lib/nba/results.js';
import { seasonFor } from '$lib/nba/season.js';
import { readPaid } from './bdl.js';
import { recordRun } from './ingest-runs.js';
import { validateRow } from './nba-ingest.js';
import { linkPlayers } from './nba-players.js';
import { seasonResults } from './nba-results.js';
import { supabaseStore } from './odds-cache.js';

const LOOKBACK_DAYS = 14;     // a long outage catches up by itself
const REREAD_DAYS = 2;        // the league corrects statistics the next morning
const REREAD_AFTER_MS = 10 * 3600e3;
const GAMES_PER_REQUEST = 3;  // about 100 lines: one page
const LIVE_MS = 45 * 1000, FINAL_MS = 10 * 60 * 1000;
const CHECK_KEY = 'nba:check:box';
const CHECK_GAMES = 6, MAX_WRONG = 0.02;
const addDays = (day, n) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 86400e3).toISOString().slice(0, 10);
const isFinal = g => /^final/i.test(g?.status_state || g?.status || '');

async function readLines(ids, options) {
  const byGame = new Map(ids.map(id => [id, []]));
  for (const s of await readPaid('stats', ids.map(id => ['game_ids[]', String(id)]), options)) {
    const line = playerLine(s);
    if (line) byGame.get(Number(s.game?.id))?.push(line);
  }
  return byGame;
}

/**
 * Lines of one game that has started, with our player ids (null for a player we do not know yet).
 * @param {object} game provider game
 * @returns {Promise<{ lines: any[], final: boolean, fetchedAt: string } | null>} final: whole and adding up to the final score; null without the plan or without data
 */
export async function liveLines(db, apiKey, game, { store = supabaseStore(db), now = Date.now(), fetchImpl = fetch } = {}) {
  if (!apiKey || !(game?.period > 0)) return null;
  const key = `nba:box:${game.id}`, over = isFinal(game);
  const hit = await store.get(key).catch(() => null);
  const age = hit ? now - Date.parse(hit.fetchedAt) : Infinity;
  if (age < (hit?.final ? FINAL_MS : LIVE_MS)) return hit;
  // One visitor refreshes it; the others get the copy from a moment ago.
  if (age < 10 * 60e3 && store.lock && !(await store.lock(`${key}:lock`, 10).catch(() => true))) return hit;
  try {
    const lines = (await readLines([game.id], { apiKey, store, now, fetchImpl, maxPages: 2, timeoutMs: 4000 })).get(game.id);
    if (!lines.length) return null;
    const ids = await linkPlayers(db, lines);
    const value = { lines: lines.map(l => ({ ...l, player_id: ids.get(l.bdlId) ?? null })), fetchedAt: new Date(now).toISOString(),
      final: over && completeBox(lines, { home: game.home_team.abbreviation, visitor: game.visitor_team.abbreviation, home_pts: game.home_team_score, visitor_pts: game.visitor_team_score }) };
    await store.put(key, value).catch(() => {});
    return value;
  } catch { return age < 10 * 60e3 ? hit : null; }
}

/** The same lines in the shape of the game page. */
export function liveBox(live, home, visitor) {
  const side = code => live.lines.filter(p => p.team === code && tookTheCourt(p)).sort((a, b) => b.minutes - a.minutes || b.pts - a.pts)
    .map(({ player_id, name, minutes, plus_minus, pts, reb, ast, fgm, fga, fg3m, fg3a, stl, blk, tov }) => ({ id: player_id, name, min: minutes, pm: plus_minus, pts, reb, ast, fgm, fga, fg3m, fg3a, stl, blk, tov }));
  const box = { home: side(home), visitor: side(visitor), source: 'balldontlie', fetchedAt: live.fetchedAt };
  return box.home.length && box.visitor.length ? box : null;
}

/** Before the first game is stored: the provider must agree with the official box scores we already have. */
async function agrees(db, results, status, options) {
  const known = await options.store.get(CHECK_KEY).catch(() => null);
  if (known?.ok) return known;
  const official = results.filter(r => status(r)?.complete && status(r).source !== 'balldontlie').slice(0, CHECK_GAMES);
  if (!official.length) return { ok: true, players: 0 };
  let players = 0, wrong = 0;
  const examples = [];
  for (let i = 0; i < official.length; i += GAMES_PER_REQUEST) {
    const chunk = official.slice(i, i + GAMES_PER_REQUEST);
    const byGame = await readLines(chunk.map(r => Number(r.game_id)), options);
    for (const r of chunk) {
      const lines = (byGame.get(Number(r.game_id)) || []).filter(tookTheCourt);
      const ids = await linkPlayers(db, lines);
      const { data, error } = await db.from('nba_player_games').select('*').eq('game_id', status(r).game_id);
      if (error) throw Object.assign(new Error('db'), { code: 'database_read' });
      const c = compareBoxes(data, lines.map(l => ({ ...l, player_name: l.name, player_id: ids.get(l.bdlId) ?? null })));
      players += c.players; wrong += c.wrong; examples.push(...c.examples);
    }
  }
  const check = { ok: wrong <= players * MAX_WRONG, at: new Date(options.now).toISOString(), games: official.length, players, wrong, examples: examples.slice(0, 12) };
  await options.store.put(CHECK_KEY, check).catch(() => {});
  return check;
}

/**
 * Stores the finished games that are missing or incomplete, newest first, and
 * reads the latest ones again for corrections. Never throws.
 * @param {{ today: string, apiKey: string, trigger?: string, maxRequests?: number }} options today = New York calendar day
 */
export async function syncBoxScores(db, { today, apiKey, trigger = 'cron', maxRequests = 8, store = supabaseStore(db), now = Date.now(), fetchImpl = fetch }) {
  const startedAt = new Date().toISOString();
  let stored = 0, games = 0, received = 0, rejected = 0, through = null, check = null;
  const skipped = [];
  const finish = async (status, code = null) => {
    // Without the plan there is nothing to report: the PC delivery has its own record.
    if (code !== 'plan_required' && code !== 'no_configured_provider' && (received || code)) await recordRun(db, { sport: 'nba', kind: 'boxscores', provider: 'balldontlie', trigger, status, started_at: startedAt,
      records_in: received, records_valid: stored, records_rejected: rejected, data_as_of: through, error_code: code, details: { games, skipped: skipped.slice(0, 20), check } });
    return { status, stored, games, skipped: skipped.length, error: code };
  };
  try {
    if (!apiKey) return await finish('skipped', 'no_configured_provider');
    const season = seasonFor(Date.parse(`${today}T12:00:00Z`)), all = await seasonResults(db, season), from = addDays(today, -LOOKBACK_DAYS);
    const recent = all.filter(r => r.game_date >= from && r.game_date <= today);
    if (!recent.length) return await finish('skipped');
    const read = await db.rpc('nba_box_status', { p_days: [...new Set(recent.map(r => r.game_date))] });
    if (read.error) return await finish('failed', 'database_read');
    const byTeam = new Map((read.data || []).map(s => [`${s.game_date}:${s.team}:${s.opponent}`, s]));
    const status = r => byTeam.get(`${r.game_date}:${r.home}:${r.visitor}`) ?? byTeam.get(`${r.game_date}:${r.visitor}:${r.home}`) ?? null;
    // The Cup final counts for nothing, and stats.nba.com leaves it out too. From April on, a game that does not count is a playoff game.
    const regular = new Set(standingRows(all).map(g => g.game_id)), spring = `${Number(season.slice(0, 4)) + 1}-04-01`;
    const seasonType = r => (regular.has(r.game_id) ? 'Regular Season' : r.counts ? 'PlayIn' : r.game_date > spring ? 'Playoffs' : null);
    const due = recent.filter(r => {
      const s = status(r);
      if (!seasonType(r) || !ownGameId(Number(r.game_id))) return false;
      return !s?.complete || (s.source === 'balldontlie' && r.game_date >= addDays(today, -REREAD_DAYS) && now - Date.parse(s.ingested_at) > REREAD_AFTER_MS);
    });
    const options = { apiKey, store, now, fetchImpl, force: trigger === 'manual' };
    check = await agrees(db, recent, status, options);
    if (!check.ok) return await finish('failed', 'sources_disagree');
    for (let i = 0; i < due.length && i < maxRequests * GAMES_PER_REQUEST; i += GAMES_PER_REQUEST) {
      const chunk = due.slice(i, i + GAMES_PER_REQUEST);
      const byGame = await readLines(chunk.map(r => Number(r.game_id)), options);
      for (const r of chunk) {
        const lines = byGame.get(Number(r.game_id)) || [], name = `${r.game_date} ${r.visitor}-${r.home}`;
        received += lines.length;
        if (!completeBox(lines, r)) { rejected += lines.length; skipped.push(`${name}: incomplete`); continue; }
        // A game half stored by the PC keeps its id, so it is completed and not repeated.
        const rows = toRows(lines, r, { gameId: status(r)?.game_id ?? ownGameId(Number(r.game_id)), seasonType: seasonType(r) });
        const invalid = rows.flatMap(({ bdlId: _, ...row }) => validateRow({ ...row, player_id: 1 }));
        if (invalid.length) { rejected += lines.length; skipped.push(`${name}: ${[...new Set(invalid)].join(', ')}`); continue; }
        const ids = await linkPlayers(db, lines.filter(tookTheCourt), { create: true });
        const final = rows.map(({ bdlId, ...row }) => ({ ...row, player_id: ids.get(bdlId), source: 'balldontlie', ingested_at: new Date(now).toISOString() }));
        if (final.some(x => !x.player_id) || new Set(final.map(x => x.player_id)).size !== final.length) { rejected += lines.length; skipped.push(`${name}: player`); continue; }
        const { error } = await db.from('nba_player_games').upsert(final, { onConflict: 'game_id,player_id' });
        if (error) throw Object.assign(new Error('db'), { code: 'database_write' });
        // Somebody new enters the list of players with his position; known ones are not touched.
        const listed = lines.filter(l => ids.has(l.bdlId) && /^[GFC](-[GFC])?$/.test(l.position ?? '')).map(l => ({ player_id: ids.get(l.bdlId), player_name: l.name, team: l.team, position: l.position, season, source: 'balldontlie' }));
        if (listed.length) await db.from('nba_players').upsert(listed, { onConflict: 'player_id', ignoreDuplicates: true });
        stored += lines.length; games++;
        if (!through || r.game_date > through) through = r.game_date;
      }
    }
    return await finish(skipped.length ? 'partial' : 'ok');
  } catch (e) {
    return finish(stored ? 'partial' : e?.code === 'plan_required' ? 'skipped' : 'failed', String(e?.code || 'error').replace(/[^a-z0-9_:-]/g, '_').slice(0, 80)).catch(() => ({ status: 'failed', stored, games, skipped: skipped.length, error: 'error' }));
  }
}

let sourceMemo = null;
/** Who the stored box scores come from, as shown on the page. */
export async function boxSource(db, now = Date.now()) {
  if (sourceMemo && now - sourceMemo.at < 10 * 60e3) return sourceMemo.value;
  try {
    const { data, error } = await db.from('nba_player_games').select('source').eq('source', 'balldontlie').limit(1);
    if (error) throw error;
    sourceMemo = { at: now, value: data?.length ? 'stats.nba.com + balldontlie' : 'stats.nba.com' };
    return sourceMemo.value;
  } catch { return 'stats.nba.com'; }
}
export function clearBoxSource() { sourceMemo = null; }
