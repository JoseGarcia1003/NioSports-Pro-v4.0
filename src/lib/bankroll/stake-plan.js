// Arithmetic of a stake against the member's own balance. No prediction and no
// advice on what to back: only what a given stake and price imply.
/**
 * @param {number} balanceMinor available balance in cents
 * @param {number} percent share of the balance per ticket (0–100)
 * @param {number} odds decimal price
 */
export function stakePlan(balanceMinor, percent, odds) {
  if (!(balanceMinor > 0) || !(percent > 0 && percent <= 100) || !(odds > 1)) return null;
  const stake = Math.floor((balanceMinor * percent) / 100);
  if (stake < 1) return null;
  const after = n => Math.round(balanceMinor * (1 - percent / 100) ** n);
  return {
    stakeMinor: stake,
    profitMinor: Math.round(stake * (odds - 1)),
    // Hit rate at which this price neither wins nor loses in the long run.
    breakEven: 1 / odds,
    // Balance left after n straight losses, staking the same share each time.
    losingRun: [5, 10].map(n => ({ n, balanceMinor: after(n), drop: 1 - (1 - percent / 100) ** n }))
  };
}
