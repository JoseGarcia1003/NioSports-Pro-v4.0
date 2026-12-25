// Outcome of sealed football and tennis forecasts, from the final result alone.
// Pure functions: the public track record is computed from them.

/** @param {[number, number]|undefined} score home and away goals */
export function settleFootball(entry, score) {
  if (!score) return { status: 'pending', actual: null };
  const actual = score[0] > score[1] ? 'home' : score[0] < score[1] ? 'away' : 'draw';
  // The simple rule every reader knows: the home side always wins.
  return { status: actual === entry.pick ? 'hit' : 'miss', actual, reference: actual === 'home' ? 'hit' : 'miss' };
}

/** @param {{ matches: { round: number, winner: string, loser: string, status: string }[], over: boolean }} draw */
export function settleTennis(entry, { matches, over }) {
  const pair = [entry.a.id, entry.b.id], round = matches.filter(m => m.round === entry.round);
  const match = round.find(m => pair.includes(m.winner) && pair.includes(m.loser));
  // A walkover is not a match. A retirement counts, as it does when the model is evaluated.
  if (match) return match.status === 'walkover' ? { status: 'void', actual: null } : { status: match.winner === entry.pick ? 'hit' : 'miss', actual: match.winner };
  // Someone withdrew after the draw and the match was never played.
  const replaced = round.some(m => pair.includes(m.winner) || pair.includes(m.loser));
  return { status: replaced || over ? 'void' : 'pending', actual: null };
}
