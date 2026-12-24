import { footballTrends } from '$lib/server/football.js';
export const load = async ({ url }) => footballTrends(url.searchParams.get('league'), url.searchParams.get('home'), url.searchParams.get('away'));
