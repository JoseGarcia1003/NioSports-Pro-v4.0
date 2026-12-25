// How old the stored box scores may be before a model must not use them. Pure.
export const MAX_AGE_DAYS = 3;

/**
 * @param {string|null|undefined} through last day the data covers (YYYY-MM-DD)
 * @param {string} day the day the data will be used for (YYYY-MM-DD)
 */
export function boxScoresFresh(through, day) {
  const age = Date.parse(`${day}T12:00:00Z`) - Date.parse(`${through}T12:00:00Z`);
  return Number.isFinite(age) && age <= MAX_AGE_DAYS * 86400e3;
}
