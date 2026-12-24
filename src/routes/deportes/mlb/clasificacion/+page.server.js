import { mlbTable } from '$lib/server/mlb.js';
export const load = ({ url }) => mlbTable(Number(url.searchParams.get('season')));
