// Match previews for a whole day from the stored final results.
import { matchPreview } from '$lib/nba/results.js';
import { seasonFor } from '$lib/nba/season.js';
import { freshness } from '$lib/sports/core/freshness.js';
import { SPORTS_CONFIG } from '$lib/sports/config.js';
import { nbaSchedule } from './nba-schedule.js';
import { seasonResults } from './nba-results.js';
import { dayFor } from './nba-props.js';

/** True when a complete sync ran after last night's games had ended (05:00 New York ≈ 10:00 UTC). */
async function upToDate(db, today) {
  const { data, error } = await db.from('ingest_runs').select('finished_at, status, details').eq('sport', 'nba').eq('kind', 'results')
    .order('finished_at', { ascending: false }).limit(1).maybeSingle();
  return !error && data?.status === 'ok' && data.details?.more === false && Date.parse(data.finished_at) >= Date.parse(`${today}T10:00:00Z`);
}

export async function loadContext(db, apiKey, offset = 0, now = Date.now()) {
  const today = dayFor(0, now), day = dayFor(offset, now);
  const [{ games }, results, current] = await Promise.all([
    nbaSchedule(db, day, apiKey, { now }), seasonResults(db, seasonFor(Date.parse(`${day}T12:00:00Z`))), upToDate(db, today)
  ]);
  const through = results.reduce((max, r) => (r.game_date > max ? r.game_date : max), '') || null;
  const fresh = freshness(SPORTS_CONFIG.nba.freshness.boxScores, through, day).usable;
  // Old results would describe a form the team no longer has: show none instead.
  if (!fresh) return { day, through, fresh, games: {} };
  // Tomorrow's rest depends on tonight's games, which have no final result yet.
  let tonight = new Set(), tonightKnown = offset === 0;
  if (offset === 1) {
    try { tonight = new Set((await nbaSchedule(db, today, apiKey, { now })).games.flatMap(g => [g.home_team.abbreviation, g.visitor_team.abbreviation])); tonightKnown = true; } catch { /* rest stays unconfirmed */ }
  }
  const withRest = form => form && { ...form, restDays: tonight.has(form.team) ? 0 : current && tonightKnown ? form.restDays : null };
  const out = {};
  for (const g of games) {
    const p = matchPreview(results, { home: g.home_team.abbreviation, visitor: g.visitor_team.abbreviation, day });
    out[g.id] = { home: withRest(p.home), visitor: withRest(p.visitor), meetings: p.meetings };
  }
  return { day, through, fresh, source: 'balldontlie', games: out };
}
