import { env } from '$env/dynamic/private';
import { billingState, gatingEnabled } from '$lib/server/access.js';

export const load = () => {
  const { open, year } = billingState(env);
  return { billing: { open, year }, beta: !gatingEnabled(env) };
};
