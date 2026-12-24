import { mlbTrends } from '$lib/server/mlb.js';
export const load = ({ url }) => mlbTrends(...['away', 'home', 'awayStarter', 'homeStarter'].map(k => url.searchParams.get(k)));
