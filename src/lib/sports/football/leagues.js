// Competitions covered by both free sources: openfootball (history and calendar,
// public domain) and Wikipedia (results of the current season). `code` is the
// one football-data.org uses, for its optional adapter.
const L = (id, slug, name, country, code, zone) => ({ id, slug, name, country, code, zone });
export const LEAGUES = Object.freeze([
  L('eng1', 'premier-league', 'Premier League', 'Inglaterra', 'PL', 'Europe/London'), L('esp1', 'laliga', 'LaLiga', 'España', 'PD', 'Europe/Madrid'),
  L('ita1', 'serie-a', 'Serie A', 'Italia', 'SA', 'Europe/Rome'), L('ger1', 'bundesliga', 'Bundesliga', 'Alemania', 'BL1', 'Europe/Berlin'),
  L('fra1', 'ligue-1', 'Ligue 1', 'Francia', 'FL1', 'Europe/Paris'), L('ned1', 'eredivisie', 'Eredivisie', 'Países Bajos', 'DED', 'Europe/Amsterdam'),
  L('por1', 'primeira-liga', 'Primeira Liga', 'Portugal', 'PPL', 'Europe/Lisbon'), L('bra1', 'brasileirao', 'Brasileirão', 'Brasil', 'BSA', 'America/Sao_Paulo'),
  L('eng2', 'championship', 'Championship', 'Inglaterra', 'ELC', 'Europe/London')
]);
export const leagueById = id => LEAGUES.find(l => l.id === id) ?? null;

const DROP = new Set(['fc', 'cf', 'afc', 'ac', 'as', 'ssc', 'ss', 'sc', 'rc', 'rcd', 'cd', 'ud', 'us', 'sv', 'vfb', 'vfl', 'tsg', 'fsv', 'bc', 'ca', 'cfc', 'ogc', 'acf', 'losc', 'sco', 'aj', 'ea', 'es', 'stade', 'club', 'de', 'do', 'da', 'futbol', 'calcio', 'balompie', 'ec', 'cr', 'se', 'sad', 'bsc', 'fk', 'fr', 'fbpa', 'fbc', 'af', 'pec', 'gd', 'cs', 'rkc', 'hsc', 'spvgg', 'osc', 'c', 'f', 'sbv', 'estac', 'foot', 'olympique', 'clube', 'praia', '1963', '2013', 'leeuwarden', 'and', '1', '04', '05', '07', '09', '1846', '1899', '1909', '1907', '1910', '29', '63', '96', '98', '1900', '1919', '1928', '1913', '1901', '1848', 'ssv', 'ksv', 'sd', 'pfc', 'aa', '65']);
// Brazilian sources add the state: «Coritiba - PR», «Botafogo RJ».
const STATE = /[\s-]+(PR|CE|GO|PE|MT|RS|MG|RJ|AL|SP|SC|BA)$/;
const plain = s => s.replace(STATE, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/ø/g, 'o').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, ' ').trim();
// Same club under names the sources write differently.
const ALIAS = {
  'internazionale milano': 'inter', 'inter milan': 'inter', 'athletic bilbao': 'athletic', 'racing santander': 'real racing santander', 'deportivo a coruna': 'deportivo la coruna', 'sporting': 'sporting cp', 'inter milano': 'inter', internazionale: 'inter', 'milan': 'milan', 'hellas verona': 'verona', 'bayern munchen': 'bayern', 'bayern munich': 'bayern',
  'bayer leverkusen': 'leverkusen', 'borussia monchengladbach': 'gladbach', 'monchengladbach': 'gladbach', 'koln': 'koln', 'cologne': 'koln', 'mainz': 'mainz', 'hertha berlin': 'hertha', 'union berlin': 'union berlin',
  'atletico madrid': 'atletico madrid', 'real betis': 'betis', 'rayo vallecano madrid': 'rayo', 'rayo vallecano': 'rayo', 'espanyol barcelona': 'espanyol', 'real sociedad': 'real sociedad', 'celta vigo': 'celta', 'deportivo alaves': 'alaves',
  'sl benfica': 'benfica', 'lazio roma': 'lazio', 'uc sampdoria': 'sampdoria', 'bor monchengladbach': 'gladbach', 'greuther furth 1903': 'greuther furth', 'gremio porto alegre': 'gremio', 'sport recife': 'recife', 'america mineiro': 'america',
  lyonnais: 'lyon', 'paris': 'paris-fc', 'borussia m gladbach': 'gladbach', 'paris saint germain': 'psg', 'rennais 1901': 'rennes', 'rennais': 'rennes', 'brestois 29': 'brest', 'brestois': 'brest', 'reims': 'reims', 'racing strasbourg alsace': 'strasbourg', 'racing club strasbourg alsace': 'strasbourg', 'strasbourg alsace': 'strasbourg',
  'lille': 'lille', 'racing lens': 'lens', 'monaco': 'monaco', 'nice': 'nice', 'angers': 'angers', 'saint etienne': 'st etienne', 'feyenoord rotterdam': 'feyenoord', 'heracles almelo': 'heracles', 'willem ii tilburg': 'willem ii', 'nec nijmegen': 'nec', 'az alkmaar': 'az', 'psv eindhoven': 'psv', 'ajax amsterdam': 'ajax',
  'sporting portugal': 'sporting cp', 'sporting cp': 'sporting cp', 'sporting braga': 'braga', 'sport lisboa e benfica': 'benfica', 'sport lisboa benfica': 'benfica', 'vitoria guimaraes': 'guimaraes', 'vitoria sport': 'guimaraes',
  'red bull bragantino': 'bragantino', 'rb bragantino': 'bragantino', 'atletico mineiro': 'mineiro', 'athletico paranaense': 'paranaense', 'atletico paranaense': 'paranaense', 'vasco gama': 'vasco', 'corinthians paulista': 'corinthians', 'atletico goianiense': 'goianiense'
};
/** Short name for headings: «Arsenal FC» → «Arsenal», «FC Bayern München» → «Bayern München». */
// Where the shortest form is ambiguous or not the usual one.
const NAMES = { mineiro: 'Atlético Mineiro', paranaense: 'Athletico Paranaense', goianiense: 'Atlético Goianiense', recife: 'Sport Recife', vasco: 'Vasco da Gama', benfica: 'Benfica', gladbach: 'Borussia Mönchengladbach', mainz: 'Mainz 05', psg: 'Paris Saint-Germain', 'paris-fc': 'Paris FC', lyon: 'Lyon', marseille: 'Marseille', brest: 'Brest', reims: 'Reims', angers: 'Angers', montpellier: 'Montpellier', 'real-racing-santander': 'Racing Santander', hoffenheim: 'Hoffenheim', hamburger: 'Hamburger SV', bayern: 'Bayern München', verona: 'Hellas Verona', benevento: 'Benevento', frosinone: 'Frosinone', brescia: 'Brescia', spezia: 'Spezia', hertha: 'Hertha Berlin', elversberg: 'Elversberg', 'las-palmas': 'Las Palmas', levante: 'Levante', eibar: 'Eibar', huesca: 'Huesca', celta: 'Celta de Vigo', braga: 'Braga', heracles: 'Heracles', maritimo: 'Marítimo', america: 'América Mineiro' };
export function shortClub(names, key = clubKey([...names][0])) {
  if (NAMES[key]) return NAMES[key];
  const tidy = n => n.replace(STATE, '').replace(/^(?:1\. )?(?:FC|AFC|RCD|RC|CD|CA|SC|SE|CR|EC|SV|UD|US|AS|AC|SS|SSC|ACF|OGC|AJ|ESTAC|Clube de|Clube do|Club|SBV|SL|GD|CF|TSG|VfB|VfL) (?=\S{4,})/, '').replace(/ (?:FC|CF|AFC|FBPA|FBC|AF|FR|EC|SAD|AC|SC|BC|C\.F\.|CFC|1\d{3}|\d{2})$/, '');
  return [...names].map(tidy).sort((a, b) => a.length - b.length || a.localeCompare(b))[0];
}

/** Stable key of a club, whatever the source calls it. */
export function clubKey(name) {
  const words = plain(name).split(' '), kept = words.filter(w => !DROP.has(w));
  const key = (kept.length ? kept : words).join(' ');
  return (ALIAS[key] ?? key).replace(/ /g, '-');
}
