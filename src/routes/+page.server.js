import { featuredMatch } from '$lib/server/featured.js';
export const load = async () => ({ featured: await featuredMatch() });
