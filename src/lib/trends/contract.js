// Shared trend record for every sport (contract v1). Pure: it stores what was
// observed, what it is compared with, the games behind it and how many
// comparisons were made. Texts travel as key + params (see text.js).

export const KINDS = Object.freeze(['vs_opponent', 'h2h', 'venue', 'absence_team', 'absence_player', 'form', 'rest', 'split', 'goals', 'surface', 'decider', 'tiebreak']);
export const STRENGTHS = Object.freeze(['solid', 'emerging', 'anecdotal']);

const finite = Number.isFinite;
export const mean = list => (list.length ? list.reduce((s, x) => s + x, 0) / list.length : null);

/** Sum of squares around the mean. */
export const spread = list => { const m = mean(list); return list.reduce((s, x) => s + (x - m) ** 2, 0); };

// Regularised incomplete beta (continued fraction), for the Student t tail.
function logGamma(x) {
  const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
  let y = x, s = 1.000000000190015;
  const t = x + 5.5 - (x + 0.5) * Math.log(x + 5.5);
  for (const k of c) s += k / ++y;
  return -t + Math.log((2.5066282746310005 * s) / x);
}
function betaFraction(x, a, b) {
  const tiny = 1e-300, guard = v => (Math.abs(v) < tiny ? tiny : v);
  let c = 1, d = 1 / guard(1 - ((a + b) * x) / (a + 1)), h = d;
  for (let m = 1; m <= 300; m++) {
    const m2 = 2 * m;
    let k = (m * (b - m) * x) / ((a - 1 + m2) * (a + m2));
    d = 1 / guard(1 + k * d); c = guard(1 + k / c); h *= d * c;
    k = (-(a + m) * (a + b + m) * x) / ((a + m2) * (a + 1 + m2));
    d = 1 / guard(1 + k * d); c = guard(1 + k / c);
    const step = d * c; h *= step;
    if (Math.abs(step - 1) < 1e-12) break;
  }
  return h;
}
function incompleteBeta(x, a, b) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const front = Math.exp(logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  return x < (a + 1) / (a + b + 2) ? (front * betaFraction(x, a, b)) / a : 1 - (front * betaFraction(1 - x, b, a)) / b;
}
/** Two-sided p value of a Student t statistic. */
export const tTest = (t, df) => (finite(t) && df > 0 ? incompleteBeta(df / (df + t * t), df / 2, 0.5) : 1);

/** t value that leaves 2.5 % on each side. */
export function tCritical(df) {
  let low = 0, high = 700;
  for (let i = 0; i < 60; i++) { const mid = (low + high) / 2; if (tTest(mid, df) > 0.05) low = mid; else high = mid; }
  return high;
}

/** Benjamini-Hochberg: p values → q values in the same order. */
export function qValues(ps) {
  const order = ps.map((p, i) => [p, i]).sort((a, b) => b[0] - a[0]);
  const out = Array(ps.length);
  let best = 1;
  order.forEach(([p, i], k) => { best = Math.min(best, (p * ps.length) / (ps.length - k)); out[i] = best; });
  return out;
}

/**
 * Observed gap pulled towards zero: with n games it keeps n / (n + k). k is the
 * measured number of games at which half of such a gap is real; null means the
 * kind did not repeat at all, so nothing is kept.
 */
export const shrink = (gap, n, k) => (k == null ? 0 : (gap * n) / (n + k));

/** The kind's own track record caps the label: what never repeats cannot be solid. */
export function strengthOf({ q, n, repeats }) {
  if (!repeats) return 'anecdotal';
  if (q < 0.05 && n >= 15) return 'solid';
  return q < 0.2 && n >= 8 ? 'emerging' : 'anecdotal';
}

const text = v => typeof v === 'string' && v.trim().length > 0;
const day = v => /^\d{4}-\d{2}-\d{2}$/.test(String(v));

/** Validates a trend; returns { ok, issues } (never throws). */
export function validateTrend(t) {
  if (!t || typeof t !== 'object') return { ok: false, issues: ['not_object'] };
  const issues = [];
  const check = (ok, name) => { if (!ok) issues.push(name); };
  check(text(t.id), 'id');
  check(['nba', 'football', 'tennis', 'mlb'].includes(t.sport), 'sport');
  check(KINDS.includes(t.kind), 'kind');
  check(['player', 'team'].includes(t.subject?.type) && t.subject.id != null && text(t.subject.name), 'subject');
  check(text(t.metric), 'metric');
  const { n, hits } = t.sample || {};
  check(Number.isInteger(n) && n > 0 && (hits == null || (Number.isInteger(hits) && hits >= 0 && hits <= n)), 'sample');
  check(day(t.sample?.from) && day(t.sample?.to) && t.sample.from <= t.sample.to, 'period');
  check(finite(t.value), 'value');
  check(finite(t.baseline?.value) && t.baseline.n > 0 && text(t.baseline.key), 'baseline');
  check(finite(t.adjusted), 'adjusted');
  check(t.interval == null || (t.interval.length === 2 && t.interval.every(finite) && t.interval[0] <= t.interval[1]), 'interval');
  check(t.q >= 0 && t.q <= 1 && Number.isInteger(t.tests) && t.tests > 0, 'q');
  check(STRENGTHS.includes(t.strength), 'strength');
  // Every game counted must be there for the reader to check.
  check(Array.isArray(t.evidence) && t.evidence.length === n && t.evidence.every(e => day(e.date) && finite(e.value)), 'evidence');
  check(text(t.textKey) && t.params && typeof t.params === 'object', 'text');
  check(day(t.asOf) && text(t.provenance?.provider), 'provenance');
  return { ok: issues.length === 0, issues };
}
