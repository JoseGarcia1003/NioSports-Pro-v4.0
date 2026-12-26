// Daily NBA signals: points props whose rule-based reading is clearly favourable
// against the sportsbook consensus line AND backed by the model's probability (on
// past games, readings the model contradicted hit less than half). Built once, sealed before tip-off,
// settled later from box scores. A signal is a summary of evidence, not a promise.
import { msg } from '$lib/i18n';
import { toGame, hitRate, sided } from './props.js';
import { analyseProp } from './analysis.js';
import { playerKey } from '$lib/product/teams.js';
import { mainBooks } from './lines.js';
import { probabilityFor } from '$lib/models/nba-props-model.js';
import { MIN_PROBABILITY, MAX_SIGNALS, MIN_BOOKS } from './signal-policy.js';

export const SIGNAL_METHOD = 'reading-model-v4';
/** Until the v3, venue and season minutes were counted on the last 20 games without saying so. A sealed text is not edited: the page adds the missing scope. */
export const partialScope = (method, title) => /^reading-(model-)?v[1-3]$/.test(method ?? '') && /^(Como (local|visitante)|(Más|Menos) minutos)$/.test(title ?? '');
export { MAX_SIGNALS };

/**
 * @param {{ players: any[], market: Record<string, any>, games: any[], defense?: any, forecasts: Map<number, any>, now?: number }} input
 *   forecasts: model distributions by player id (server/nba-forecast.js);
 *   players: board rows (tuples in `games`); market: player-points consensus by playerKey.
 */
export function buildSignals({ players, market, games, defense = null, forecasts, now = Date.now() }) {
  const start = new Map(games.map(g => [g.id, Date.parse(g.datetime)]));
  const out = [];
  for (const p of players) {
    const tip = start.get(p.gameId);
    if (!Number.isFinite(tip) || tip <= now) continue; // sealed only before tip-off
    const m = market?.[playerKey(p.name)];
    if (!m || !Number.isFinite(m.consensus) || mainBooks(m.books).length < MIN_BOOKS) continue;
    const history = p.games.map(toGame);
    const dist = forecasts.get(p.id)?.pts;
    if (!dist) continue; // no probability, no signal
    for (const side of ['over', 'under']) {
      const model = probabilityFor(dist, m.consensus, side);
      if (model.p < MIN_PROBABILITY) continue;
      const r = analyseProp({ games: history, stat: 'pts', side, line: m.consensus, opponent: p.opp, home: p.home, defense });
      if (r.reading !== 'favorable') continue;
      const l10 = sided(hitRate(history, 'pts', m.consensus, 10), side);
      out.push({
        playerId: p.id, name: p.name, team: p.team, opponent: p.opp, home: p.home, gameId: p.gameId,
        tipoff: new Date(tip).toISOString(), stat: 'pts', side, line: m.consensus, books: mainBooks(m.books).length,
        favour: r.favour, against: r.against, l10: { hits: l10.hits, n: l10.over + l10.under },
        model,
        findings: r.findings.filter(f => f.weight !== 0 || f.caution).map(f => ({ weight: f.weight, title: f.title, text: f.text }))
      });
    }
  }
  return out
    .sort((a, b) => b.model.p - a.model.p || (b.favour - b.against) - (a.favour - a.against))
    .slice(0, MAX_SIGNALS);
}

/** Result of one signal from the player's box score on that day (null while pending). */
export function settle(entry, boxScore) {
  if (!boxScore || !Number.isFinite(boxScore.pts)) return { status: 'pending' };
  if (boxScore.absent) return { status: 'void', actual: boxScore.pts, reason: msg('No jugó') };
  const v = boxScore.pts;
  if (v === entry.line) return { status: 'push', actual: v };
  const over = v > entry.line;
  return { status: (entry.side === 'over') === over ? 'hit' : 'miss', actual: v };
}

/** Totals over settled signals; never a rate without its sample. */
export function summarize(results) {
  const count = s => results.filter(r => r.status === s).length;
  const hits = count('hit'), misses = count('miss');
  const decided = hits + misses;
  return { hits, misses, pushes: count('push'), voids: count('void'), pending: count('pending'), decided, rate: decided ? hits / decided : null };
}
