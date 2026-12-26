import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/svelte';
const api = vi.hoisted(() => vi.fn());
const firebase = vi.hoisted(() => ({ confirmIdentity: vi.fn(async () => {}), deleteLogin: vi.fn(async () => {}), saveDisplayName: vi.fn(async () => {}) }));
vi.mock('$lib/services/authenticated-fetch.js', () => ({ authenticatedFetch: api }));
vi.mock('$lib/firebase', () => firebase);
vi.mock('$app/navigation', () => ({ goto: vi.fn() }));
import Account from '../../src/lib/components/AccountExperience.svelte';
import { authStore } from '../../src/lib/stores/auth.js';
import { subscription } from '../../src/lib/stores/subscription.js';

const user = { uid: 'u1', email: 'ana@example.test', emailVerified: true, displayName: 'Ana', providerData: [{ providerId: 'password' }], metadata: { creationTime: 'Sat, 01 Aug 2026 12:00:00 GMT' } };
function open(sub = {}) {
  authStore.setUser(user); subscription.set({ plan: 'free', status: 'none', beta: true, ...sub });
  return render(Account);
}
api.mockImplementation(async url => new Response('{}', { status: url === '/api/ops/health' ? 403 : 200 }));
afterEach(() => { cleanup(); vi.clearAllMocks(); authStore.setUser(null); });

describe('plan of the account', () => {
  it('opens everything during the beta and marks the limits afterwards', () => {
    open(); expect(document.body.textContent).not.toContain('Solo en Pro'); cleanup();
    open({ beta: false }); expect(document.body.textContent).toContain('Solo en Pro');
  });
  it('shows the launch settings only to the owner', () => {
    open(); expect(document.body.textContent).not.toContain('Lanzamiento de Pro'); cleanup();
    open({ owner: true, setup: { gating: false, billing: false, secret: true, webhook: true, month: true, year: false } });
    expect(document.body.textContent).toContain('Ajustes: 2 de 5');
    expect(document.body.textContent).toContain('Propietario');
  });
});

describe('trying the payment', () => {
  const setup = { gating: true, billing: false, secret: true, webhook: true, month: true, year: false, sandbox: true };
  it('is offered to the owner once the processor is connected', async () => {
    const screen = open({ owner: true, setup });
    expect(document.body.textContent).toContain('Modo de prueba');
    await fireEvent.click(screen.getByRole('button', { name: 'Probar el pago' }));
    expect(api.mock.calls.some(([url]) => url === '/api/billing/checkout')).toBe(true);
  });
  it('is not offered before that, nor after a payment, which can be managed', () => {
    let screen = open({ owner: true, setup: { ...setup, webhook: false } });
    expect(screen.queryByRole('button', { name: 'Probar el pago' })).toBeNull(); cleanup();
    screen = open({ owner: true, setup, plan: 'pro', status: 'active' });
    expect(screen.queryByRole('button', { name: 'Probar el pago' })).toBeNull();
    expect(document.body.textContent).toContain('Pago recibido: plan pro, estado active.');
    expect(screen.getByRole('button', { name: 'Gestionar suscripción' })).toBeTruthy();
  });
});

describe('deleting the account', () => {
  async function fill(screen) {
    await fireEvent.click(screen.getByRole('button', { name: 'Eliminar' }));
    const submit = screen.getByRole('button', { name: 'Borrar mi cuenta para siempre' });
    expect(submit.disabled).toBe(true);
    await fireEvent.click(screen.getByRole('checkbox'));
    await fireEvent.input(screen.getByLabelText(/Tu contraseña/), { target: { value: 'secret' } });
    return submit;
  }
  it('confirms who it is, erases the data and then the login', async () => {
    await fireEvent.click(await fill(open()));
    await waitFor(() => expect(firebase.deleteLogin).toHaveBeenCalled());
    expect(firebase.confirmIdentity).toHaveBeenCalledWith('secret');
    expect(api).toHaveBeenCalledWith('/api/account', { method: 'DELETE' });
  });
  it('touches nothing when the password is wrong', async () => {
    firebase.confirmIdentity.mockRejectedValueOnce({ code: 'auth/wrong-password' });
    const screen = open();
    await fireEvent.click(await fill(screen));
    expect((await screen.findByRole('alert')).textContent).toBe('Esa contraseña no es correcta.');
    expect(api).not.toHaveBeenCalledWith('/api/account', expect.anything());
    expect(firebase.deleteLogin).not.toHaveBeenCalled();
  });
  it('keeps the login when the data could not be erased', async () => {
    api.mockImplementationOnce(async () => new Response('{}', { status: 403 })).mockImplementationOnce(async () => new Response('{"error":"active_subscription"}', { status: 409 }));
    const screen = open();
    await fireEvent.click(await fill(screen));
    expect((await screen.findByRole('alert')).textContent).toContain('suscripción activa');
    expect(firebase.deleteLogin).not.toHaveBeenCalled();
  });
});
