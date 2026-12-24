import { footballGames } from '$lib/server/football.js';
export const load = async ({ url }) => footballGames(url.searchParams.get('league'));
