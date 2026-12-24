// MLB clubs by Retrosheet code, with the abbreviation people know, the league,
// the division and a club colour for monograms (no logos).
const T = (abbr, name, league, division, color) => ({ abbr, name, league, division, color });
export const MLB_TEAMS = Object.freeze({
  BAL: T('BAL', 'Baltimore Orioles', 'AL', 'E', '#df4601'), BOS: T('BOS', 'Boston Red Sox', 'AL', 'E', '#bd3039'), NYA: T('NYY', 'New York Yankees', 'AL', 'E', '#1c2f57'), TBA: T('TB', 'Tampa Bay Rays', 'AL', 'E', '#3a7cc0'), TOR: T('TOR', 'Toronto Blue Jays', 'AL', 'E', '#134a8e'),
  CHA: T('CWS', 'Chicago White Sox', 'AL', 'C', '#3b3f45'), CLE: T('CLE', 'Cleveland Guardians', 'AL', 'C', '#e31937'), DET: T('DET', 'Detroit Tigers', 'AL', 'C', '#0c2c56'), KCA: T('KC', 'Kansas City Royals', 'AL', 'C', '#004687'), MIN: T('MIN', 'Minnesota Twins', 'AL', 'C', '#d31145'),
  ATH: T('ATH', 'Athletics', 'AL', 'W', '#006341'), HOU: T('HOU', 'Houston Astros', 'AL', 'W', '#eb6e1f'), ANA: T('LAA', 'Los Angeles Angels', 'AL', 'W', '#ba0021'), SEA: T('SEA', 'Seattle Mariners', 'AL', 'W', '#005c5c'), TEX: T('TEX', 'Texas Rangers', 'AL', 'W', '#003278'),
  ATL: T('ATL', 'Atlanta Braves', 'NL', 'E', '#ce1141'), MIA: T('MIA', 'Miami Marlins', 'NL', 'E', '#00a3e0'), NYN: T('NYM', 'New York Mets', 'NL', 'E', '#ff5910'), PHI: T('PHI', 'Philadelphia Phillies', 'NL', 'E', '#e81828'), WAS: T('WSH', 'Washington Nationals', 'NL', 'E', '#ab0003'),
  CHN: T('CHC', 'Chicago Cubs', 'NL', 'C', '#0e3386'), CIN: T('CIN', 'Cincinnati Reds', 'NL', 'C', '#c6011f'), MIL: T('MIL', 'Milwaukee Brewers', 'NL', 'C', '#b6922e'), PIT: T('PIT', 'Pittsburgh Pirates', 'NL', 'C', '#fdb827'), SLN: T('STL', 'St. Louis Cardinals', 'NL', 'C', '#c41e3a'),
  ARI: T('ARI', 'Arizona Diamondbacks', 'NL', 'W', '#a71930'), COL: T('COL', 'Colorado Rockies', 'NL', 'W', '#51308f'), LAN: T('LAD', 'Los Angeles Dodgers', 'NL', 'W', '#005a9c'), SDN: T('SD', 'San Diego Padres', 'NL', 'W', '#6b4a2b'), SFN: T('SF', 'San Francisco Giants', 'NL', 'W', '#fd5a1e')
});
// The Athletics played as OAK until 2024: same club, one code.
export const clubCode = code => (code === 'OAK' ? 'ATH' : code);
/** Club by abbreviation or by full name, as each provider writes them. */
export const clubByAbbr = (abbr, name = null) => Object.keys(MLB_TEAMS).find(k => MLB_TEAMS[k].abbr === abbr || MLB_TEAMS[k].name === name) ?? null;
// Retrosheet keeps the first name of each park; these are the names in use.
export const PARK_NAMES = { HOU03: 'Daikin Park', MIL06: 'American Family Field', SEA03: 'T-Mobile Park', MIA02: 'loanDepot park', CHI12: 'Rate Field', STL10: 'Busch Stadium', ARL03: 'Globe Life Field', NYC21: 'Yankee Stadium', ANA01: 'Angel Stadium', BAL12: 'Camden Yards' };
