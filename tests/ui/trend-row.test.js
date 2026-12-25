import { afterEach, beforeEach, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/svelte';
import TrendRow from '../../src/lib/components/TrendRow.svelte';
import { loadMessages } from '../../src/lib/i18n/index.js';

const trend = extra => ({ id: 't', metric: 'win', sample: { n: 8, hits: 4, from: '2026-10-01', to: '2026-12-01' }, value: 0.5, baseline: { value: 0.43, n: 40 }, adjusted: 0.44, strength: 'solid', evidence: [{ date: '2026-12-01', opponent: 'X', home: true, value: 1 }], ...extra });
const colours = props => { const { container } = render(TrendRow, props); return container.querySelectorAll('.now.up, .now.down, .strip .hit:not(.even), .proof .up, .proof .down').length; };
beforeEach(() => loadMessages('es'));
afterEach(cleanup);

it('colours only what has support and tends to repeat', () => {
  expect(colours({ trend: trend(), percent: true })).toBeGreaterThan(0);
  expect(colours({ trend: trend({ strength: 'anecdotal' }), percent: true })).toBe(0);
  expect(colours({ trend: trend(), percent: true, expects: false })).toBe(0);
});
it('never colours two figures that read the same', () => {
  expect(colours({ trend: trend({ value: 0.914, baseline: { value: 0.911, n: 40 } }), percent: true })).toBe(0);
});
