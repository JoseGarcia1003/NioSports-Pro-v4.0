import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { movedTo } from '../../src/lib/product/redirects.js';
import { appPath } from '../../src/lib/i18n/locale.js';

describe('retired addresses', () => {
  it.each([
    ['/picks', '/predictions'], ['/tracking', '/predictions#history-title'], ['/public', '/predictions#history-title'], ['/stats', '/bankroll'], ['/results', '/bankroll'],
    ['/totales', '/sports/nba/puntos'], ['/sports/nba/analisis', '/sports/nba/puntos'], ['/sports', '/sports/nba'],
    ['/deportes', '/sports/nba'], ['/deportes/futbol/tendencias', '/sports/nba'], ['/tennis/player/one', '/sports/nba'],
    ['/en/sports', '/en/sports/nba'], ['/en/sports/soccer/trends', '/en/sports/nba'], ['/en/sports/tennis/', '/en/sports/nba']
  ])('%s leads to %s, which exists', (from, to) => {
    expect(movedTo(from)).toBe(to);
    expect(movedTo(to.split('#')[0])).toBeNull();
    expect(existsSync(`src/routes${appPath(to.split('#')[0])}/+page.svelte`)).toBe(true);
  });
  it('leaves every other address alone', () => {
    for (const path of ['/', '/en', '/sports/nba', '/en/sports/nba/trends', '/sports/nba/props', '/deportes-x', '/tennisfoo']) expect(movedTo(path)).toBeNull();
  });
  it('sends the old team-props tab to Mercado de puntos and keeps players on Props', async () => {
    const { load } = await import('../../src/routes/sports/nba/props/+page.js');
    let thrown;
    try { load({ url: new URL('http://x/sports/nba/props?vista=equipos') }); } catch (err) { thrown = err; }
    expect(thrown).toMatchObject({ status: 308, location: '/sports/nba/puntos' });
    expect(load({ url: new URL('http://x/sports/nba/props') })).toBeUndefined();
  });
});
