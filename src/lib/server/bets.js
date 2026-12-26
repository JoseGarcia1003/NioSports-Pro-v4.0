// Bets saved with their pick: checks them against the real schedule when they are
// recorded and settles them from final results. Team markets settle within
// minutes of the end (balldontlie's free games endpoint is live). Player markets
// do the same with the ALL-STAR plan, once the statistics add up to the final
// score; without it, when the stored box score arrives.
import { readSelection, settleGame, settlePlayer, liveValue, standing } from '$lib/bankroll/picks.js';
import { bankrollMetrics } from '$lib/bankroll/metrics.js';
import { toResult } from '$lib/nba/results.js';
import { tookTheCourt } from '$lib/nba/bdl-stats.js';
import { liveLines } from './nba-box.js';
import { nbaSchedule } from './nba-schedule.js';
import { dayFor } from './nba-props.js';

const MAX_DAYS = 3;       // schedule days read per call: the provider allows 5 requests a minute
const MAX_LIVE_GAMES = 8;
const MAX_PENDING = 1000;
const HISTORY = 500;
const isFinal = g => /^final/i.test(g.status_state || g.status || '');
const isOff = g => g.postponed || /postponed|cancel/i.test(g.status_state || g.status || '');
const fail = code => Object.assign(new Error(code), { code });

/** The full pick to store. Teams, names and times come from our data, never from the request. */
export async function preparePick(db, env, raw, { now = Date.now(), schedule = nbaSchedule } = {}) {
  const pick = readSelection(raw);
  if (!pick || ![dayFor(-1, now), dayFor(0, now), dayFor(1, now)].includes(pick.day)) throw fail('invalid');
  let games;
  try { games = (await schedule(db, pick.day, env.BALLDONTLIE_API_KEY || '')).games; } catch { throw fail('unavailable'); }
  const g = games.find(x => x.id === pick.gameId);
  if (!g) throw fail('invalid');
  if (isFinal(g) || isOff(g)) throw fail('closed');
  const home = g.home_team.abbreviation, visitor = g.visitor_team.abbreviation;
  if (pick.team && ![home, visitor].includes(pick.team)) throw fail('invalid');
  if (pick.market === 'player') {
    const { data, error } = await db.from('nba_player_games').select('player_name, team').eq('player_id', pick.playerId).order('game_date', { ascending: false }).limit(1).maybeSingle();
    if (error) throw fail('unavailable');
    if (!data || ![home, visitor].includes(data.team)) throw fail('invalid');
    pick.name = data.player_name; pick.team = data.team;
  }
  const tipoff = Date.parse(g.datetime);
  return { ...pick, home, visitor, tipoff: Number.isFinite(tipoff) ? new Date(tipoff).toISOString() : null, late: Number.isFinite(tipoff) && tipoff <= now };
}

async function boxScores(db, tickets) {
  const players = tickets.filter(t => t.pick.market === 'player');
  if (!players.length) return () => null;
  const days = [...new Set(players.map(t => t.pick.day))];
  const [rows, played] = await Promise.all([
    db.from('nba_complete_player_games').select('player_id, game_date, minutes, pts, reb, ast, fg3m, tov, stl, blk, source').in('player_id', [...new Set(players.map(t => t.pick.playerId))]).in('game_date', days),
    db.rpc('nba_teams_played', { p_days: days })
  ]);
  if (rows.error || played.error) return () => null;
  const box = new Map((rows.data || []).map(r => [`${r.player_id}:${r.game_date}`, r]));
  const teams = new Set((played.data || []).map(r => `${r.team}:${r.game_date}`));
  // His team has a complete box score and he is not in it: he did not play.
  return p => box.get(`${p.playerId}:${p.day}`) ?? (teams.has(`${p.team}:${p.day}`) ? { absent: true } : null);
}

const liveState = (pick, g, line) => {
  const started = g.period > 0 && !isOff(g);
  const value = !started ? null : line ? settlePlayer({ ...pick, side: 'over' }, line).actual ?? null : liveValue(pick, g);
  return { game: { datetime: g.datetime, status: g.status, status_state: g.status_state, period: g.period, time: g.time, postponed: g.postponed },
    score: started ? [g.visitor_team_score, g.home_team_score] : null, value, standing: standing(pick, value) };
};

/**
 * Settles every pending pick whose result is known; one member's or everybody's.
 * @returns {Promise<{ settled: number, pending: number, live: Record<string, object> }>}
 */
export async function settlePicks(db, env, { uid = null, now = Date.now(), schedule = nbaSchedule, lines = liveLines } = {}) {
  let query = db.from('bankroll_tickets').select('id, pick').eq('status', 'pending').not('pick', 'is', null);
  if (uid) query = query.eq('user_id', uid);
  const { data, error } = await query.order('created_at', { ascending: true }).limit(MAX_PENDING);
  if (error) throw new Error('tickets_unavailable');
  const live = {};
  const due = (data || []).filter(t => !t.pick.tipoff || Date.parse(t.pick.tipoff) <= now);
  if (!due.length) return { settled: 0, pending: data?.length ?? 0, live };

  const ids = [...new Set(due.map(t => t.pick.gameId))];
  const stored = await db.from('nba_results').select('game_id, game_date, home, visitor, home_pts, visitor_pts, home_periods, visitor_periods, overtime').in('game_id', ids);
  const results = new Map((stored.error ? [] : stored.data || []).map(r => [Number(r.game_id), r]));
  const games = new Map();
  const days = [...new Set(due.filter(t => !results.has(t.pick.gameId)).map(t => t.pick.day))].sort().reverse().slice(0, MAX_DAYS);
  await Promise.all(days.map(async day => {
    try {
      for (const g of (await schedule(db, day, env.BALLDONTLIE_API_KEY || '')).games) {
        games.set(g.id, g);
        const r = toResult(g);
        if (r && !results.has(g.id)) results.set(g.id, r);
      }
    } catch { /* the bet stays pending: nothing is settled without a source */ }
  }));
  const boxFor = await boxScores(db, due);
  const waiting = [...new Set(due.filter(t => t.pick.market === 'player' && games.get(t.pick.gameId)?.period > 0 && !boxFor(t.pick)).map(t => t.pick.gameId))].slice(0, MAX_LIVE_GAMES);
  const playing = new Map(await Promise.all(waiting.map(async id => [id, await lines(db, env.BALLDONTLIE_API_KEY || '', games.get(id), { now }).catch(() => null)])));

  let settled = 0;
  for (const { id, pick } of due) {
    const g = games.get(pick.gameId), r = results.get(pick.gameId);
    const tonight = pick.market === 'player' ? playing.get(pick.gameId) : null;
    const line = tonight?.lines.find(l => l.player_id === pick.playerId) ?? null;
    // Settled only on a finished game whose players add up to the score. A player of
    // his team we could not identify may be him: then the stored box score decides.
    const unknown = tonight?.lines.some(l => !l.player_id && l.team === pick.team && tookTheCourt(l));
    const finished = tonight?.final && r ? (line && tookTheCourt(line) ? { ...line, source: 'balldontlie' } : unknown ? null : { absent: true, source: 'balldontlie' }) : null;
    const box = pick.market === 'player' ? boxFor(pick) ?? finished : null;
    // Played on another day: sportsbooks differ on whether the bet stands, so the member decides.
    const moved = r ? String(r.game_date) !== pick.day : g ? isOff(g) : now - Date.parse(pick.tipoff) > 36 * 3600e3;
    const verdict = moved ? { review: 'postponed' } : pick.market === 'player' ? (box ? settlePlayer(pick, box) : null) : r ? settleGame(pick, r) : null;
    if (verdict?.outcome) {
      const { data: done, error: failure } = await db.rpc('bankroll_settle_auto', { p_ticket: id, p_outcome: verdict.outcome,
        p_result: { actual: verdict.actual, ...(r ? { score: [r.visitor_pts, r.home_pts] } : {}), source: pick.market === 'player' ? box.source ?? 'stats.nba.com' : 'balldontlie' } });
      if (!failure) { if (done) settled++; continue; }
    }
    live[id] = { ...(g ? liveState(pick, g, line) : {}), ...(r ? { score: [r.visitor_pts, r.home_pts] } : {}), final: !!r,
      review: verdict?.review ?? null };
  }
  return { settled, pending: (data?.length ?? 0) - settled, live };
}

/** Everything the bankroll and bets pages show, already settled up to this moment. */
export async function bankrollView(db, env, uid, { settle = true, snapshot = null } = {}) {
  let live = {};
  if (settle) { try { live = (await settlePicks(db, env, { uid })).live; } catch { /* shown as still pending */ } }
  let data = snapshot;
  if (!data) {
    const read = await db.rpc('bankroll_snapshot', { p_user: uid });
    if (read.error) throw new Error('snapshot');
    data = read.data;
  }
  const view = { ...data, live, metrics: null, history: null };
  try {
    const [all, closed] = await Promise.all([
      db.from('bankroll_tickets').select('status, stake_minor, odds').eq('user_id', uid).limit(5000),
      db.from('bankroll_tickets').select('id, stake_minor, odds, status, note, pick, result, created_at, settled_at, settled_by').eq('user_id', uid).neq('status', 'pending').order('settled_at', { ascending: false }).limit(HISTORY)
    ]);
    if (!all.error) view.metrics = bankrollMetrics(all.data || [], data?.wallet);
    if (!closed.error) view.history = closed.data || [];
  } catch { /* the balance stands without them */ }
  return view;
}
