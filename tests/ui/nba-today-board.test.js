import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, cleanup, fireEvent, waitFor } from '@testing-library/svelte';
import NbaTodayBoard from '../../src/lib/components/NbaTodayBoard.svelte';
import { resetNbaToday } from '../../src/lib/stores/nba-today.js';

const team = (a, n) => ({ id: a, abbreviation: a, full_name: `${n} Team`, name: n });
const games = Array.from({ length: 15 }, (_, k) => ({ id: k + 1, datetime: new Date(Date.now() + (k + 1) * 3600e3).toISOString(), status: 'scheduled', status_state: 'scheduled', period: 0, visitor_team: team(`V${k}`, `Visit${k}`), home_team: team(`H${k}`, `Home${k}`) }));
const serve = list => vi.fn(url => Promise.resolve(String(url).includes('/api/odds/') ? new Response('{}', { status: 503 }) : new Response(JSON.stringify({ data: list }), { headers: { 'X-Data-Source': 'balldontlie' } })));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); resetNbaToday(); });

describe('NbaTodayBoard', () => {
  it('reserves its space while loading, then opens with the next game and offers the rest', async () => {
    let release;
    vi.stubGlobal('fetch', vi.fn(url => (String(url).includes('/api/odds/') ? Promise.resolve(new Response('{}', { status: 503 })) : new Promise(r => { release = () => r(new Response(JSON.stringify({ data: games }), { headers: { 'X-Data-Source': 'balldontlie' } })); }))));
    const screen = render(NbaTodayBoard);
    await waitFor(() => expect(screen.getByRole('status', { name: 'Cargando partidos' })).toBeTruthy());
    release();
    await screen.findByText('15 partidos');
    expect(screen.getAllByRole('button', { name: /Visit\d+ Team en Home\d+ Team/ })).toHaveLength(15);
    expect(screen.getByRole('heading', { name: 'Visit0 Team' })).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: /Visit7 Team/ }));
    expect(screen.getByRole('heading', { name: 'Visit7 Team' })).toBeTruthy();
  });
  it('shows a single game without a strip to choose from', async () => {
    vi.stubGlobal('fetch', serve(games.slice(0, 1)));
    const screen = render(NbaTodayBoard);
    await screen.findByText('1 partido');
    expect(screen.queryByRole('group', { name: 'Partidos NBA' })).toBeNull();
  });
});
