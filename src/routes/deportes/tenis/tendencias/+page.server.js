import { tennisTrends } from '$lib/server/tennis.js';
export const load = async ({ url }) => tennisTrends(url.searchParams.get('tour'), Object.fromEntries(url.searchParams));
