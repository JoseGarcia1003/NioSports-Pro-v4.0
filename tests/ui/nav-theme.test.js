import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, cleanup, fireEvent } from '@testing-library/svelte';

vi.mock('$app/stores', async () => {
  const { readable } = await import('svelte/store');
  return { page: readable({ url: new URL('http://localhost/today') }) };
});
vi.mock('$app/navigation', () => ({ goto: vi.fn(), invalidateAll: vi.fn() }));

import Nav from '../../src/lib/components/Nav.svelte';
import { theme } from '../../src/lib/stores/ui.js';

afterEach(() => { cleanup(); theme.set('dark'); });

describe('theme button', () => {
  it('switches to light and back, and remembers the choice', async () => {
    const button = render(Nav).getByRole('button', { name: 'Cambiar tema' });
    await fireEvent.click(button);
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(localStorage.getItem('ns_theme')).toBe('light');
    await fireEvent.click(button);
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(localStorage.getItem('ns_theme')).toBe('dark');
  });
});
