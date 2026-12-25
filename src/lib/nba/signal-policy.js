// Which readings become published signals. Shared with the backtest so the policy
// that is evaluated is the policy that runs.
/** Minimum model probability of the chosen side. */
export const MIN_PROBABILITY = 0.55;
export const MAX_SIGNALS = 12;
/** A line offered by one or two books can be an outlier: it is not a market. */
export const MIN_BOOKS = 3;
