// src/lib/stores/subscription.js
import { writable } from 'svelte/store';

// Current user subscription state
export const subscription = writable({
  plan: 'free',
  status: 'none',        // 'none', 'active', 'canceled', 'past_due'
  stripeCustomerId: null,
  stripeSubscriptionId: null,
  currentPeriodEnd: null,
});

let generation = 0;
export function resetSubscription() {
  generation++;
  subscription.set({ plan: 'free', status: 'none' });
}
// Load server-verified entitlements; discard responses from older sessions.
export async function loadSubscription() {
  const current = ++generation;
  subscription.set({ plan: 'free', status: 'loading' });
  try {
    const { authenticatedFetch } = await import('$lib/services/authenticated-fetch.js');
    const response = await authenticatedFetch('/api/account');
    if (!response.ok) throw new Error('Subscription unavailable');
    const result = await response.json();
    if (current === generation) subscription.set(result);
  } catch {
    if (current === generation) subscription.set({ plan: 'free', status: 'unavailable' });
  }
}
