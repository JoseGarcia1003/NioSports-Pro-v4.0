import { tennisGames } from '$lib/server/tennis.js';
export const load = async ({ url }) => tennisGames(url.searchParams.get('tour'));
