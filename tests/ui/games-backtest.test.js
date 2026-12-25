import { afterEach, expect, it } from 'vitest';
import { render, cleanup } from '@testing-library/svelte';
import GamesBacktest from '../../src/lib/components/GamesBacktest.svelte';
import backtest from '../../src/lib/models/evaluations/nba-games-1.0.0.json';

afterEach(cleanup);

it('shows every period of the published evaluation, and only those', () => {
  const screen = render(GamesBacktest, { props: { model: { id: 'nba-games', version: '1.0.0', backtest } } });
  expect(screen.getAllByRole('rowheader', { name: 'Margen' })).toHaveLength(Object.keys(backtest.test.markets).length);
  expect(screen.queryByText('2.ª mitad')).toBeNull();
});
