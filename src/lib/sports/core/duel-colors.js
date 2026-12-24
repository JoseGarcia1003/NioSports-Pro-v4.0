// Colours of any pair of sides on the duel: base, lifted for thin bars, and ink.
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const light = c => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
const hex = c => `#${c.map(x => Math.round(x).toString(16).padStart(2, '0')).join('')}`;
export function lifted(color) {
  let c = rgb(color);
  for (let i = 0; i < 12 && light(c) < 105; i++) c = c.map(x => x + (255 - x) * 0.12);
  return hex(c);
}
/** Text colour that reads on a club colour. */
export const inkOn = color => (light(rgb(color)) > 150 ? '#14161a' : '#fff');
export const badgeStyle = color => `--team:${color};--team-ink:${inkOn(color)}`;
export const pairStyle = (left, right) => `--v:${left};--h:${right};--vb:${lifted(left)};--hb:${lifted(right)}`;
