// Builds trend records (src/lib/trends/contract.js) for the sports whose data
// is a plain list of games. The comparison and the grading are the shared ones.
import { compare, grade } from '$lib/nba/trends.js';
import { shrink } from '$lib/trends/contract.js';

/**
 * @param {{ sport: string, kind: string, subject: object, opponent?: object|null, metric: string, condition: object, inside: any[], outside: any[],
 *   value: (g: any) => number, shown?: (g: any) => number, evidence: { repeats: boolean, k: number|null }, group?: number, baselineKey: string,
 *   min?: number, reference?: number, params?: object, textKey: string }} options
 *   `value` is compared; `shown` is what the reader sees for each game. `group`: part of the gap known from the whole group (left/right in baseball).
 */
export function buildTrend({ sport, kind, subject, opponent = null, metric, condition, inside, outside, value, shown = value, evidence, group = 0, baselineKey, min = 3, reference = 8, params = {}, textKey }) {
  const r = compare(inside, outside, value, reference);
  if (!r || r.n < min) return null;
  const dates = r.used.map(g => g.date).sort();
  return {
    id: `${sport}:${kind}:${subject.id}:${metric}:${Object.entries(condition).map(([k, v]) => `${k}-${v}`).join('-')}`,
    sport, kind, subject, opponent, eventId: null, metric, condition,
    sample: { n: r.n, hits: r.used.filter(g => value(g) > r.reference).length, from: dates[0], to: dates.at(-1) },
    value: r.value, baseline: { value: r.reference, n: r.m, key: baselineKey },
    adjusted: r.reference + group + shrink(r.gap - group, r.n, evidence.repeats ? evidence.k : null), interval: r.interval, p: r.p,
    evidence: latest(r.used, r.n).map(g => ({ eventId: String(g.i), date: g.date, opponent: g.opponentName ?? g.opponent, home: g.home, value: shown(g), ...(g.score && { score: g.score }) })), textKey, params
  };
}
/** One search: every comparison made goes in, so the correction counts them all. */
export const gradeAll = (trends, evidence, meta) => { const list = trends.filter(Boolean); return list.length ? grade(list, evidence.repeats, meta) : []; };
const LISTED = 20;
/** What travels to the page: the latest games of each trend; the counts keep the whole sample. */
export const brief = value => (Array.isArray(value) ? value.map(brief) : value && typeof value === 'object' ? (Array.isArray(value.evidence) && value.sample ? { ...value, evidence: value.evidence.slice(0, LISTED) } : Object.fromEntries(Object.entries(value).map(([k, v]) => [k, brief(v)]))) : value);
export const latest = (list, n) => [...list].sort((a, b) => b.date.localeCompare(a.date) || b.i - a.i).slice(0, n);
