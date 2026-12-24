import { tennisRanking } from '$lib/server/tennis.js';
export const load = async ({ url }) => tennisRanking(url.searchParams.get('tour'));
