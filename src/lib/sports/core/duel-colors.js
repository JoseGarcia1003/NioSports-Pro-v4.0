// Colours of any pair of sides on the duel: base, lifted for thin bars, and ink.
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const light = c => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
const hex = c => `#${c.map(x => Math.round(x).toString(16).padStart(2, '0')).join('')}`;
export function lifted(color) {
  let c = rgb(color);
  for (let i = 0; i < 12 && light(c) < 105; i++) c = c.map(x => x + (255 - x) * 0.12);
  return hex(c);
}
const luminance = color => { const [r, g, b] = rgb(color).map(x => x / 255).map(x => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
/** Text colour that reads on a club colour: one of white or black always reaches 4.5:1 (WCAG AA). */
export const inkOn = color => { const l = luminance(color); return 1.05 / (l + 0.05) >= (l + 0.05) / 0.05 ? '#ffffff' : '#000000'; };
export const badgeStyle = color => `--team:${color};--team-ink:${inkOn(color)}`;
export const pairStyle = (left, right) => `--v:${left};--h:${right};--vb:${lifted(left)};--hb:${lifted(right)}`;
