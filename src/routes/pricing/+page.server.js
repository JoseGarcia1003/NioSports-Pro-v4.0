import { env } from '$env/dynamic/private';
import { billingState } from '$lib/server/access.js';

export const load = () => ({ billing: billingState(env) });
