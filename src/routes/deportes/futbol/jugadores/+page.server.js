import { footballPlayers } from '$lib/server/football.js';
export const load = async ({ url }) => footballPlayers(url.searchParams.get('league'));
