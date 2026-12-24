// Does a kind of trend last? Compares the gap seen first with the gap seen
// afterwards, each against its own reference games.
export const mean = l => (l.length ? l.reduce((s, x) => s + x, 0) / l.length : null);
export const group = (list, key) => { const m = new Map(); for (const x of list) { const k = key(x), l = m.get(k); if (l) l.push(x); else m.set(k, [x]); } return m; };
const MIN_KEPT = 0.25; // a kind "repeats" when at least a quarter of the gap stays

function seeded(seed) {
  return () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Pairs { cluster, first, later, n, nFirst } → share kept, 95 % interval (resampling clusters) and k. */
export function kept(pairs, seed = 20261224) {
  const random = seeded(seed);
  const sums = [...group(pairs, p => p.cluster).values()].map(l => [l.reduce((s, p) => s + p.n * p.first * p.later, 0), l.reduce((s, p) => s + p.n * p.first ** 2, 0)]);
  const ratio = l => l.reduce((s, x) => s + x[0], 0) / l.reduce((s, x) => s + x[1], 0);
  const boot = Array.from({ length: 1000 }, () => ratio(sums.map(() => sums[Math.floor(random() * sums.length)]))).sort((a, b) => a - b);
  const share = ratio(sums), low = boot[24], high = boot[974];
  const n = pairs.reduce((s, p) => s + p.n * p.nFirst, 0) / pairs.reduce((s, p) => s + p.n, 0);
  return { pairs: pairs.length, subjects: sums.length, share, interval: [low, high], repeats: low > 0 && share >= MIN_KEPT, k: low > 0 ? Math.max(0, (n * (1 - share)) / share) : null };
}

/**
 * Gap inside/outside a condition in one season and in the next one.
 * @param {Array} games each with `season` @param {(g) => boolean} inside @param {(g) => number} value
 */
export function seasonPairs(cluster, games, inside, value, { min = 3, reference = 8 } = {}) {
  const gaps = [...group(games, g => g.season)].map(([season, list]) => {
    const a = list.filter(inside), b = list.filter(g => !inside(g));
    return a.length >= min && b.length >= reference ? { season, n: a.length, gap: mean(a.map(value)) - mean(b.map(value)) } : null;
  }).filter(Boolean).sort((a, b) => a.season - b.season);
  return gaps.slice(1).flatMap((g, i) => (g.season === gaps[i].season + 1 ? [{ cluster, first: gaps[i].gap, later: g.gap, n: g.n, nFirst: gaps[i].n }] : []));
}

export const rounded = v => (typeof v === 'number' ? Number(v.toPrecision(4)) : Array.isArray(v) ? v.map(rounded) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, rounded(x)])) : v);
