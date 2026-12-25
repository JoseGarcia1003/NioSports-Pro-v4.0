// Per-sport configuration: markets, providers per data kind, freshness policy,
// sealing ledger key. Adding a provider = write an adapter in providers/ and
// list its id here; no sport module or page has to change.
import { msg } from '$lib/i18n';
export const DATA_KINDS = Object.freeze(['schedule', 'results', 'boxscores', 'odds', 'injuries', 'lineups']);

export const SPORTS_CONFIG = Object.freeze({
  nba: {
    id: 'nba', name: msg('Baloncesto (NBA)'), timezone: 'America/New_York',
    markets: ['points', 'rebounds', 'assists', 'threes', 'turnovers', 'steals', 'blocks', 'pra', 'pr', 'pa', 'ra', 'winner', 'margin', 'game_total', 'team_points', 'halves', 'quarters'],
    modelled: {
      ...Object.fromEntries(['points', 'rebounds', 'assists', 'threes', 'turnovers', 'steals', 'blocks', 'pra', 'pr', 'pa', 'ra'].map(m => [m, 'nba-props@2.0.0'])),
      ...Object.fromEntries(['winner', 'margin', 'game_total', 'team_points', 'halves', 'quarters'].map(m => [m, 'nba-games@1.0.0']))
    },
    providers: { schedule: ['balldontlie'], results: ['balldontlie'], boxscores: ['nba-stats-ingest'], odds: ['the-odds-api'], injuries: [], lineups: [] },
    freshness: { boxScores: { maxAgeDays: 3 }, odds: { maxAgeHours: 8 }, schedule: { maxAgeHours: 12 } }
  },
  football: {
    id: 'football', name: msg('Fútbol'), timezone: 'America/Guayaquil',
    markets: ['match_result', 'total_goals', 'both_teams_score'],
    modelled: { match_result: 'football-goals@1.0.0', total_goals: 'football-goals@1.0.0', both_teams_score: 'football-goals@1.0.0' },
    providers: { schedule: ['openfootball', 'football-data', 'api-football'], results: ['wikipedia', 'football-data', 'api-football'], boxscores: ['api-football'], odds: ['the-odds-api'], injuries: ['api-football'], lineups: ['openfootball', 'api-football'] },
    freshness: { boxScores: { maxAgeDays: 8 }, odds: { maxAgeHours: 8 }, schedule: { maxAgeHours: 12 } }
  },
  tennis: {
    id: 'tennis', name: msg('Tenis'), timezone: 'UTC',
    markets: ['match_winner', 'total_games'],
    modelled: { match_winner: 'tennis-elo@1.0.0' },
    providers: { schedule: ['wikipedia', 'tennis-feed'], results: ['wikipedia', 'tennis-archive', 'tennis-feed'], boxscores: [], odds: [], injuries: [], lineups: [] },
    freshness: { boxScores: { maxAgeDays: 14 }, odds: { maxAgeHours: 6 }, schedule: { maxAgeHours: 12 } }
  },
  mlb: {
    id: 'mlb', name: msg('Béisbol (MLB)'), timezone: 'America/New_York',
    markets: ['moneyline', 'run_total', 'pitcher_strikeouts'],
    modelled: { moneyline: 'mlb-runs@1.0.0', run_total: 'mlb-runs@1.0.0' },
    providers: { schedule: ['balldontlie-mlb'], results: ['retrosheet'], boxscores: ['retrosheet'], odds: ['the-odds-api'], injuries: [], lineups: ['retrosheet'] },
    freshness: { boxScores: { maxAgeDays: 3 }, odds: { maxAgeHours: 8 }, schedule: { maxAgeHours: 12 } }
  }
});

export const SPORT_IDS = Object.freeze(Object.keys(SPORTS_CONFIG));
