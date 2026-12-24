// Daily refresh of football and tennis from Wikipedia: two or three requests a
// day, one after the other, and never a retry when the service asks to wait.
// What does not pass the checks is not stored: the previous copy stays.
import { SITE } from '$lib/product/page-meta.js';
import { LEAGUES } from '$lib/sports/football/leagues.js';
import { leaguePages, parseResults, parseScorers } from '$lib/sports/football/wikipedia.js';
import { withResults } from '$lib/sports/football/league.js';
import { TOURS, playerKey } from '$lib/sports/tennis/tour.js';
import { parseDraw, parseRanking, parseSeason } from '$lib/sports/tennis/wikipedia.js';
import { agentFor, fetchPages } from '$lib/sports/core/wikipedia-api.js';
import { FOOTBALL_KEY, storedLeague } from './football.js';
import { TENNIS_KEY, storedTour } from './tennis.js';
import { supabaseStore } from './odds-cache.js';
import { recordRun } from './sync.js';

const RANKING = 'Current tennis rankings', DAY = 86400e3, PER_REQUEST = 45, AGAIN = 21, SOON = 4;
const iso = t => new Date(t).toISOString().slice(0, 10);

/** A results grid is accepted when every pair is in the calendar, scores are plausible and nothing stored is contradicted. */
export function checkGrid(stored, fresh) {
  if (!fresh.results.length || !fresh.update) return 'empty_grid';
  if (fresh.results.some(([, , h, a]) => h > 15 || a > 15)) return 'implausible_score';
  const score = new Map(stored.matches.filter(m => m.season === stored.season).map(m => [`${m.h}|${m.a}`, [m.hg, m.ag]]));
  const seen = fresh.results.filter(([h, a]) => score.has(`${h}|${a}`)), wrong = seen.filter(([h, a, x, y]) => { const s = score.get(`${h}|${a}`); return s[0] !== x || s[1] !== y; });
  if (wrong.length > 2) return 'contradicts_stored'; // one or two may be later corrections
  if (seen.length < score.size * .9) return 'results_missing';
  return withResults(stored, fresh).unmatched ? 'unknown_pair' : null;
}
/** A draw is accepted with at least three readable matches and nobody playing twice in a round. */
export const checkDraw = list => { const by = new Map(); for (const m of list) for (const p of [m.a, m.b]) { const k = `${m.round}|${p}`; by.set(k, (by.get(k) ?? 0) + 1); } return list.length >= 3 && [...by].every(([k, n]) => k.startsWith('null') || n === 1); };

/** Draws worth reading today: those being played or just finished, and any not stored yet. */
export function drawsToRead(calendar, known, today) {
  const from = iso(Date.parse(today) - AGAIN * DAY), until = iso(Date.parse(today) + SOON * DAY);
  return calendar.filter(e => e.linked && e.date <= until && (e.date >= from || !known.has(e.draw))).sort((a, b) => b.date.localeCompare(a.date));
}

export async function syncWikipedia(db, { today = iso(Date.now()), trigger = 'cron', store = supabaseStore(db), fetchImpl = fetch, now = () => Date.now(), budgetMs = 40000 } = {}) {
  const started = now(), startedAt = new Date(started).toISOString(), agent = agentFor(SITE), left = () => budgetMs - (now() - started);
  const seasons = [...new Set([today, iso(Date.parse(today) + 10 * DAY)].map(d => Number(d.slice(0, 4))))];
  const leagues = await Promise.all(LEAGUES.map(async l => { const stored = await storedLeague(l.id); return { id: l.id, stored, names: leaguePages(l.id, stored.season) }; }));
  const titles = [...new Set([...leagues.flatMap(l => [l.names.page, l.names.results]), RANKING, ...seasons.flatMap(y => TOURS.map(t => `${y} ${t.name} Tour`))])];
  const pages = new Map(); let stop = null;
  // A page left out of an answer for its size is asked for again, twice at most.
  async function read(list) {
    let pending = list.filter(t => !pages.has(t));
    for (let i = 0; i < 3 && pending.length && !stop; i++) {
      if (left() < 3000) { stop = 'out_of_time'; break; }
      const r = await fetchPages(pending.slice(0, PER_REQUEST), { agent, fetchImpl, timeoutMs: Math.min(20000, left()) }).catch(() => ({ status: 0, pages: new Map() }));
      if (r.status !== 200) { stop = r.status ? `http_${r.status}` : 'network_error'; break; }
      for (const [t, p] of r.pages) pages.set(t, p);
      pending = pending.filter(t => !pages.has(t));
    }
  }
  const text = t => pages.get(t)?.text ?? null, stamp = () => new Date(now()).toISOString();
  await read(titles);

  const football = { stored: 0, through: null, problems: [] };
  for (const { id, stored, names } of leagues) {
    const grid = text(names.results); if (!grid) { football.problems.push(`${id}:no_page`); continue; }
    const fresh = { season: stored.season, ...parseResults(grid), scorers: parseScorers(text(names.page) ?? ''), fetchedAt: stamp() }, problem = checkGrid(stored, fresh);
    if (problem) { football.problems.push(`${id}:${problem}`); continue; }
    if (!fresh.scorers.length) delete fresh.scorers;
    try { await store.put(FOOTBALL_KEY(id), fresh); football.stored++; if (fresh.update !== 'complete' && (football.through ?? '') < fresh.update) football.through = fresh.update; } catch { football.problems.push(`${id}:store`); }
  }

  const tennis = { stored: 0, draws: 0, ranking: null, through: null, problems: [] }, plan = [];
  for (const t of TOURS) {
    const women = t.id === 'wta', stored = await storedTour(t.id), before = await store.get(TENNIS_KEY(t.id)).catch(() => null);
    const calendar = seasons.flatMap(season => { const page = text(`${season} ${t.name} Tour`); return page ? [...parseSeason(page, season, women, { ahead: true })].map(([draw, e]) => ({ draw, season, ...e, level: e.level ?? '250', linked: /[–-] .*singles$/i.test(draw) })).filter(e => e.draw.startsWith(`${season} `)) : []; });
    const known = new Set([...stored.events.keys(), ...(before?.events ?? []).map(e => e.draw)]);
    plan.push({ t, women, before, calendar, due: drawsToRead(calendar, known, today) });
  }
  await read(plan.flatMap(p => p.due.map(e => e.draw)).slice(0, 2 * PER_REQUEST));
  for (const { t, women, before, calendar, due } of plan) {
    if (!calendar.length) { tennis.problems.push(`${t.id}:no_calendar`); continue; }
    const events = new Map((before?.events ?? []).map(e => [e.draw, e])), page = text(RANKING), ranking = page && parseRanking(page, women);
    for (const { linked, ...e } of due) {
      const source = text(e.draw); if (!source) continue; // the draw is not out yet
      const list = parseDraw(source, { open: true }); if (!checkDraw(list)) { if (list.length) tennis.problems.push(`${t.id}:draw`); continue; }
      events.set(e.draw, { ...e, list }); tennis.draws++; if ((tennis.through ?? '') < e.date) tennis.through = e.date;
    }
    const fresh = { fetchedAt: stamp(), events: [...events.values()], calendar: calendar.filter(e => e.date >= today).map(({ linked, ...e }) => e),
      ranking: ranking?.rows.length >= 10 && ranking.asOf ? { asOf: ranking.asOf, rows: ranking.rows.map(r => ({ ...r, id: playerKey(r.player) })) } : before?.ranking ?? null };
    try { await store.put(TENNIS_KEY(t.id), fresh); tennis.stored++; tennis.ranking = fresh.ranking?.asOf ?? tennis.ranking; } catch { tennis.problems.push(`${t.id}:store`); }
  }
  const report = async (sport, r, total) => {
    const status = !r.stored ? 'failed' : r.stored < total || r.problems.length || stop ? 'partial' : 'ok';
    await recordRun(db, { sport, kind: 'results', provider: 'wikipedia', trigger, status, started_at: startedAt, records_in: total, records_valid: r.stored, records_rejected: total - r.stored, data_as_of: r.through ?? r.ranking ?? null, error_code: r.stored === total ? null : stop ?? 'check_failed', details: { problems: r.problems.slice(0, 12), ...(r.draws != null && { draws: r.draws }) } });
    return { status, stored: r.stored, through: r.through, ...(r.problems.length && { problems: r.problems }), ...(stop && { error: stop }) };
  };
  return { football: await report('football', football, LEAGUES.length), tennis: await report('tennis', tennis, TOURS.length) };
}
