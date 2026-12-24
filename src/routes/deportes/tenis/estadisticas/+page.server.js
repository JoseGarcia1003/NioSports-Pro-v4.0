import { tennisStats } from '$lib/server/tennis.js';
export const load = async ({ url }) => tennisStats(url.searchParams.get('tour'));
