// The sportsbooks' line for a player. Pure; shared by the server and the pages.

/** Below this price a side is a heavy favourite: the book is offering an alternate line, not its main one. */
export const MIN_MAIN_PRICE = 1.6;

/** Books offering their main line; every book when none looks like a main line. */
export function mainBooks(books) {
  const main = books.filter(b => !(Math.min(b.over, b.under) < MIN_MAIN_PRICE));
  return main.length ? main : books;
}

/**
 * Median of the main lines, always a line some book offers: between two middle
 * lines, the one with the most even prices (12.5 and 13.5 never become a 13).
 */
export function consensusLine(books) {
  const gap = b => Math.abs(1 / b.over - 1 / b.under);
  const main = [...mainBooks(books)].sort((a, b) => a.point - b.point || gap(a) - gap(b));
  if (!main.length) return null;
  const low = main[Math.ceil(main.length / 2) - 1].point, high = main[Math.floor(main.length / 2)].point;
  if (low === high) return low;
  const evenness = point => Math.min(...main.filter(b => b.point === point).map(gap));
  return evenness(high) < evenness(low) ? high : low;
}
