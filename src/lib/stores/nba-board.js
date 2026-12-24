import { authenticatedFetch } from '$lib/services/authenticated-fetch.js';

// Props jugadores and Mercado de puntos read the same day's board: moving
// between them within two minutes reuses it instead of loading it again.
const FRESH_MS = 2 * 60 * 1000;
let kept = {};
export function resetNbaBoard() { kept = {}; }

/** The board already in memory for that day, or null. */
export function keptBoard(day, now = Date.now()) {
  return kept[day] && now - kept[day].at < FRESH_MS ? kept[day].body : null;
}

export async function fetchBoard(day, signal) {
  const res = await authenticatedFetch(`/api/nba/props${day ? '?day=1' : ''}`, { signal });
  const body = await res.json();
  if (!res.ok) throw new Error(body.error);
  kept[day] = { at: Date.now(), body };
  return body;
}
