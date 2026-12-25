// Public track record computed from the sealed ledger only. Every sealed entry
// counts: settled ones as hit/miss/push/void, the rest as pending. Nothing can be
// left out selectively because the input is the whole hash chain.
import { settle } from '../nba/signals.js';
import { scoreForecasts } from './calibration.js';

/** Settled rows for one revealed seal record. boxFor(entry, day) → box score or null; matchFor(doc, entry) → outcome of a football or tennis entry. */
export function settledEntries(seal, boxFor, matchFor = () => ({ status: 'pending' })) {
  const doc = JSON.parse(seal.text);
  return doc.entries.map(e => {
    const r = doc.sport === 'nba' ? settle(e, boxFor(e, doc.day)) : matchFor(doc, e);
    return { sport: doc.sport, market: doc.market, day: doc.day, model: e.model?.model || `${doc.model.id}@${doc.model.version}`,
      p: Number.isFinite(e.model?.p) ? e.model.p : null, outcome: r.status, actual: r.actual ?? null, interval: e.model?.interval80 ?? null, reference: r.reference ?? null,
      backfilled: !!seal.backfilled, seq: seal.seq, hash: seal.hash };
  });
}

const group = (rows, key) => {
  const m = new Map();
  for (const r of rows) (m.get(key(r)) || m.set(key(r), []).get(key(r))).push(r);
  return [...m.entries()].map(([k, list]) => ({ key: k, ...scoreForecasts(list) }));
};

/** Monday of the week a day belongs to. */
export function weekOf(day) {
  const t = Date.parse(`${day}T12:00:00Z`), back = (new Date(t).getUTCDay() + 6) % 7;
  return new Date(t - back * 86400e3).toISOString().slice(0, 10);
}
/** What a simple rule would have hit on the same settled entries, where one exists. */
function referenceOf(rows) {
  const list = rows.filter(r => r.reference);
  return list.length ? { n: list.length, hitRate: list.filter(r => r.reference === 'hit').length / list.length } : null;
}

export function trackRecord(rows) {
  const withP = rows.filter(r => r.p != null);
  return {
    overall: scoreForecasts(rows),
    // Calibration metrics only exist for entries that carried a model probability.
    probabilistic: scoreForecasts(withP),
    sealedBeforeEvent: scoreForecasts(rows.filter(r => !r.backfilled)),
    retroactive: scoreForecasts(rows.filter(r => r.backfilled)),
    bySport: group(rows, r => r.sport).map(g => ({ ...g, reference: referenceOf(rows.filter(r => r.sport === g.key)) })),
    byMarket: group(rows, r => `${r.sport}:${r.market}`),
    byModel: group(rows, r => r.model),
    byWeek: group(rows, r => `${weekOf(r.day)}:${r.sport}`).map(({ key, ...g }) => ({ week: key.slice(0, 10), sport: key.slice(11), ...g })).sort((a, b) => b.week.localeCompare(a.week) || a.sport.localeCompare(b.sport)),
    byMonth: group(rows, r => r.day.slice(0, 7)).sort((a, b) => a.key.localeCompare(b.key))
  };
}
