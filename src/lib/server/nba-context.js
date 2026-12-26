// Match previews for a whole day from the stored final results.
import { matchPreview, recentByTeam, teamRanks } from '$lib/nba/results.js';
import { seasonFor } from '$lib/nba/season.js';
import { boxScoresFresh } from '$lib/nba/freshness.js';
import { nbaSchedule } from './nba-schedule.js';
import { meetingsOf, seasonResults } from './nba-results.js';
import { dayFor } from './nba-props.js';

/** True when a complete sync ran after last night's games had ended (05:00 New York ≈ 10:00 UTC). */
async function upToDate(db, today) {
  const { data, error } = await db.from('ingest_runs').select('finished_at, status, details').eq('sport', 'nba').eq('kind', 'results')
    .order('finished_at', { ascending: false }).limit(1).maybeSingle();
  return !error && data?.status === 'ok' && data.details?.more === false && Date.parse(data.finished_at) >= Date.parse(`${today}T10:00:00Z`);
}

/** One game in depth: every game of both teams this season, their place in the league and their past meetings. */
async function gameDetail(db, results, { home_team: h, visitor_team: v }, day) {
  const teams = [h.abbreviation, v.abbreviation], past = results.filter(r => r.game_date < day);
  const { teams: ranked, ...league } = teamRanks(past);
  return { season: recentByTeam(past, teams, null, 110), ...league, ranks: Object.fromEntries(teams.map(t => [t, ranked[t] ?? null])),
    meetings: recentByTeam(await meetingsOf(db, ...teams, day), [teams[0]], null, 10)[teams[0]] ?? [] };
}

/** @param {number|null} only id of the one game to return, with its `detail` */
export async function loadContext(db, apiKey, offset = 0, now = Date.now(), only = null) {
  const today = dayFor(0, now), day = dayFor(offset, now);
  const [{ games }, results, current] = await Promise.all([
    nbaSchedule(db, day, apiKey, { now }), seasonResults(db, seasonFor(Date.parse(`${day}T12:00:00Z`))), upToDate(db, today)
  ]);
  const through = results.reduce((max, r) => (r.game_date > max ? r.game_date : max), '') || null;
  const fresh = boxScoresFresh(through, day);
  // Old results would describe a form the team no longer has: show none instead.
  if (!fresh) return { day, through, fresh, games: {} };
  // Tomorrow's rest depends on tonight's games, which have no final result yet.
  let tonight = new Set(), tonightKnown = offset === 0;
  if (offset === 1) {
    try { tonight = new Set((await nbaSchedule(db, today, apiKey, { now })).games.flatMap(g => [g.home_team.abbreviation, g.visitor_team.abbreviation])); tonightKnown = true; } catch { /* rest stays unconfirmed */ }
  }
  const withRest = form => form && { ...form, restDays: tonight.has(form.team) ? 0 : current && tonightKnown ? form.restDays : null };
  const out = {};
  for (const g of only == null ? games : games.filter(x => Number(x.id) === only)) {
    const p = matchPreview(results, { home: g.home_team.abbreviation, visitor: g.visitor_team.abbreviation, day });
    out[g.id] = { home: withRest(p.home), visitor: withRest(p.visitor), meetings: p.meetings, ...(only == null ? {} : { detail: await gameDetail(db, results, g, day) }) };
  }
  return { day, through, fresh, source: 'balldontlie', games: out };
}
