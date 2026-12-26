import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, cleanup, fireEvent } from '@testing-library/svelte';
const authenticatedFetch = vi.hoisted(() => vi.fn());
vi.mock('$lib/services/authenticated-fetch.js', () => ({ authenticatedFetch }));
import Pricing from '../../src/routes/pricing/+page.svelte';
import { authStore } from '../../src/lib/stores/auth.js';
import { subscription } from '../../src/lib/stores/subscription.js';

afterEach(() => { cleanup(); authStore.setUser(null); subscription.set({ plan: 'free', status: 'none' }); authenticatedFetch.mockReset(); });
const open = { billing: { open: true, year: true } };

describe('Planes during the open beta', () => {
  it('shows both plans, says nothing is charged and offers no way to pay', () => {
    authStore.setUser(null); // a visitor whose session check has finished
    const screen = render(Pricing, { data: { billing: { open: false, year: false }, beta: true } });
    const text = document.body.textContent;
    expect(text).toContain('Incluido en la beta');
    expect(text).toContain('Precio previsto; hoy no se cobra.');
    // Retired or never-built features must not be sold.
    for (const gone of ['Exportar CSV', 'Elite', '29,99']) expect(text).not.toContain(gone);
    expect(screen.queryByRole('button', { name: /Pasar a Pro/ })).toBeNull();
    expect(screen.getByRole('link', { name: /Crear cuenta gratis/ }).getAttribute('href')).toBe('/login?modo=registro');
  });
  it('never says that everything is free once the limits are on', () => {
    authStore.setUser(null);
    const screen = render(Pricing);
    const text = document.body.textContent;
    for (const old of ['todo Pro es gratis', 'Incluido en la beta', 'gratis durante la beta']) expect(text).not.toContain(old);
    expect(text).toContain('Todavía no se puede contratar.');
    expect(screen.queryByRole('button', { name: /Pasar a Pro/ })).toBeNull();
  });
  it('switches between the monthly and the yearly price', async () => {
    const screen = render(Pricing);
    await fireEvent.click(screen.getByRole('button', { name: 'Mensual' }));
    expect(document.body.textContent).toContain('14,99');
    await fireEvent.click(screen.getByRole('button', { name: /Anual/ }));
    expect(document.body.textContent).toContain('119,99');
  });
  it('does not flash the sign-up call while the session of a returning member is still being restored', () => {
    authStore.setLoading(true);
    const screen = render(Pricing);
    expect(screen.queryByRole('link', { name: /Crear cuenta gratis/ })).toBeNull();
  });
});

describe('Planes once charging is open', () => {
  it('asks the server for the chosen interval', async () => {
    authStore.setUser({ uid: 'u1' });
    authenticatedFetch.mockResolvedValue(new Response('{"error":"billing_error"}', { status: 502 }));
    const screen = render(Pricing, { data: open });
    await fireEvent.click(screen.getByRole('button', { name: 'Mensual' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Pasar a Pro' }));
    expect(JSON.parse(authenticatedFetch.mock.calls[0][1].body)).toEqual({ interval: 'month' });
  });
  it('sends subscribers to their account instead of selling again', () => {
    authStore.setUser({ uid: 'u1' }); subscription.set({ plan: 'pro', status: 'active' });
    const screen = render(Pricing, { data: open });
    expect(screen.queryByRole('button', { name: 'Pasar a Pro' })).toBeNull();
    expect(screen.getByRole('link', { name: /Gestionar en tu cuenta/ }).getAttribute('href')).toBe('/account');
  });
});
