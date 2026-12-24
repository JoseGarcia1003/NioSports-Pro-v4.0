// Level of each tennis player, overall and per surface, moved by every result.
// Only the order of the matches and who won are used; the same functions run in
// evaluation and in production.
export const TENNIS_MODEL = 'tennis-elo@1.0.0';
export const TENNIS_SPEC = Object.freeze({
  start: 1500,
  step: 240, offset: 16, power: 0.36,    // K = step / (matches + offset) ** power
  surface: 0.35,                         // weight of the surface level in the blend
  scale: 0.8,                            // spread of the best-of-three chances
  long: 1.4,                             // the better player wins best-of-five more often
  rust: 0.004,                           // share of the lead over the average lost per idle day after two months
  last: Object.freeze({ 3: 0.75, 5: 0.63 }) // sets are not independent: fewer matches reach the last one than chance alone would give
});
export const SURFACES = Object.freeze(['hard', 'clay', 'grass']);
const surfaceOf = s => (s === 'carpet' ? 'hard' : s);
const player = spec => ({ all: spec.start, hard: spec.start, clay: spec.start, grass: spec.start, n: 0, on: { hard: 0, clay: 0, grass: 0 }, last: null });
const days = (a, b) => (Date.parse(b) - Date.parse(a)) / 86400e3;

export const createTennisState = () => ({ players: {} });
const get = (state, id, spec) => (state.players[id] ??= player(spec));
/** Blend of the overall level and the one shown on this surface. */
export function levelOn(p, surface, date = null, spec = TENNIS_SPEC) {
  if (!p) return spec.start;
  const own = (1 - spec.surface) * p.all + spec.surface * p[surfaceOf(surface)], idle = date && p.last ? Math.max(0, days(p.last, date) - 60) : 0;
  return spec.start + (own - spec.start) * Math.max(.6, 1 - spec.rust * idle);
}
/** Chance that `a` wins. @param {{ a: string, b: string, surface: string, bestOf: 3|5, date?: string }} match */
export function winChance(state, { a, b, surface, bestOf = 3, date = null }, spec = TENNIS_SPEC) {
  const gap = levelOn(state.players[a], surface, date, spec) - levelOn(state.players[b], surface, date, spec);
  return 1 / (1 + 10 ** (-(gap * spec.scale * (bestOf === 5 ? spec.long : 1)) / 400));
}
const step = (n, spec) => spec.step / (n + spec.offset) ** spec.power;
/** Walkovers say nothing about the level and are not applied. */
export function applyTennisMatch(state, { winner, loser, surface, date }, spec = TENNIS_SPEC) {
  const w = get(state, winner, spec), l = get(state, loser, spec), s = surfaceOf(surface), kw = step(w.n, spec), kl = step(l.n, spec);
  const move = key => { const miss = 1 - 1 / (1 + 10 ** ((l[key] - w[key]) / 400)); w[key] += kw * miss; l[key] -= kl * miss; };
  move('all'); move(s);
  for (const p of [w, l]) { p.n++; p.on[s]++; p.last = date; }
}
