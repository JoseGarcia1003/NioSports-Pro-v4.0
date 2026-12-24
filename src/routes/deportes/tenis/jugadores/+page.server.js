import { tennisPlayers } from '$lib/server/tennis.js';
export const load = async ({ url }) => tennisPlayers(url.searchParams.get('tour'));
