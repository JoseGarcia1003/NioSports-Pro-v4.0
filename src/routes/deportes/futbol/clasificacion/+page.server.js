import { footballTable } from '$lib/server/football.js';
export const load = async ({ url }) => footballTable(url.searchParams.get('league'), Number(url.searchParams.get('season')));
