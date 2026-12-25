// Writes the coefficients the site loads and the evaluation it publishes with them.
import { writeFileSync } from 'node:fs';

const round = v => (typeof v === 'number' ? Number(v.toPrecision(10)) : Array.isArray(v) ? v.map(round) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, round(x)])) : v);
const write = (path, value) => writeFileSync(new URL(`../../src/lib/models/${path}`, import.meta.url), `${JSON.stringify(round(value), null, 1)}\n`);

export function writeModel(id, version, coefficients, evaluation) {
  write(`${id}-coefficients.json`, coefficients);
  write(`evaluations/${id}-${version}.json`, evaluation);
}
