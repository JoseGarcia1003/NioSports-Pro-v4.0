// Which findings of an NBA matchup deserve to be read first. Pure.

/** Ordinary game-to-game swing of each statistic. */
const SWING = { points: 6.2, rebounds: 2.5, assists: 1.9 };
const impact = ({ t, a }) => (Math.abs(t.adjusted - t.baseline.value) / SWING[t.metric]) * (a.missedLast ? 1.25 : 1);

/**
 * Teammates who change most without a leader, one line per player and only with
 * solid support. A leader who missed the last game counts more: it is likelier now.
 */
export function topAbsences(absences, limit = 3) {
  return (absences ?? []).flatMap(a => a.onMates.filter(t => t.strength === 'solid').map(t => ({ t, a })))
    .sort((x, y) => impact(y) - impact(x))
    .filter((x, i, all) => all.findIndex(z => z.t.subject.id === x.t.subject.id) === i).slice(0, limit);
}
