// Addresses that no longer exist and the page that took their place, so saved
// links and search results keep working. Pure; applied in hooks.server.js.
const MOVED = {
  '/sports': '/sports/nba',
  '/en/sports': '/en/sports/nba',
  '/sports/nba/analisis': '/sports/nba/puntos',
  '/totales': '/sports/nba/puntos',
  '/picks': '/predictions',
  '/public': '/predictions#history-title',
  '/tracking': '/predictions#history-title',
  '/stats': '/bankroll',
  '/results': '/bankroll'
};
// Football, tennis and baseball were retired on 25 Dec 2026, with every page under them.
const RETIRED = [['/en/sports/soccer', '/en/sports/nba'], ['/en/sports/mlb', '/en/sports/nba'], ['/en/sports/tennis', '/en/sports/nba'], ['/deportes', '/sports/nba'], ['/tennis', '/sports/nba']];

/** Where a retired address lives now, or null. */
export function movedTo(pathname) {
  const path = pathname.replace(/\/+$/, '') || '/';
  if (Object.hasOwn(MOVED, path)) return MOVED[path];
  return RETIRED.find(([root]) => path === root || path.startsWith(`${root}/`))?.[1] ?? null;
}
