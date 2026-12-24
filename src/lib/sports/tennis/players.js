// How a tennis player is shown: three letters of the surname on the colour of
// their country (no photos and no logos).
const COLOR = { ARG: '#6cace4', ARM: '#d8901f', AUS: '#1f7a4a', AUT: '#d2122e', AZE: '#00a3c7', BEL: '#d9a400', BIH: '#1d3f8f', BLR: '#0f7a3c', BOL: '#0f7a3c', BRA: '#0b9150', BUL: '#1f8a5c', CAN: '#d2122e', CHI: '#c8102e', CHN: '#de2910', COL: '#d9b500', CRO: '#c8203c', CYP: '#d57800', CZE: '#11457e', DEN: '#c60c30', DOM: '#1d428a', ECU: '#d9b500', EGY: '#a5122a', ESP: '#c60b1e', EST: '#2d7fc1', FIN: '#1f4f9d', FRA: '#1f3f95', GBR: '#1b2f6b', GEO: '#d2122e', GER: '#d9a400', GRE: '#1d6fb8', HUN: '#436f4d', IND: '#e07b2a', INA: '#c8102e', ISR: '#1f5fae', ITA: '#1f7fc1', JPN: '#bc002d', KAZ: '#00a3b5', KOR: '#1d4fa0', LAT: '#9e3039', LTU: '#c99700', LUX: '#00a3dd', MDA: '#1f4fa0', MNE: '#c8203c', MON: '#e63031', MEX: '#006847', NED: '#e8731a', NOR: '#ba0c2f', NZL: '#2b2b2b', PAR: '#d52b1e', PER: '#c8102e', PHI: '#1d4fa0', POL: '#d4213d', POR: '#0b6b3a', ROU: '#c99700', RSA: '#0b7a4b', RUS: '#8a1f2f', SLO: '#1f6fb0', SRB: '#b5203a', SUI: '#d52b1e', SVK: '#1f5fae', SWE: '#1f6aa5', THA: '#2d2a6a', TPE: '#1d4fa0', TUN: '#e70013', TUR: '#c8102e', UKR: '#2f6fd0', URU: '#5a9bd5', USA: '#28437f', UZB: '#1f9ab5' };
const FAMILY_FIRST = ['CHN', 'KOR', 'TPE'], SPARE = '#7a6a4f';
export const countryColor = flag => COLOR[flag] ?? '#5b6470';
const surname = ({ name, flag }) => { const words = name.split(' '); return FAMILY_FIRST.includes(flag) ? words[0] : words.at(-1); };
/** @param {{ id: string, name: string, flag: string|null }} p */
export const playerFace = p => ({ id: p.id, name: p.name, flag: p.flag ?? null, abbr: surname(p).replace(/[^\p{L}]/gu, '').slice(0, 3).toUpperCase(), color: countryColor(p.flag) });
/** Two players of the same country need two colours. */
export const pairFaces = (a, b) => (a.color === b.color ? [a, { ...b, color: SPARE }] : [a, b]);
