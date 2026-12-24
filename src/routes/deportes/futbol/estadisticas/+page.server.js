import { footballStats } from '$lib/server/football.js';
export const load = async ({ url }) => footballStats(url.searchParams.get('league'));
