/** Parsing and scaling of recipe quantities such as "1 1/2", "1/4" or "2-3". */

function parseOne(part: string): number | undefined {
  const m = part.trim().match(/^(\d+(?:\.\d+)?)?\s*(?:(\d+)\s*\/\s*(\d+))?$/);
  if (!m || (m[1] == null && m[2] == null)) return undefined;
  const whole = m[1] ? Number(m[1]) : 0;
  const frac = m[2] && Number(m[3]) ? Number(m[2]) / Number(m[3]) : 0;
  return whole + frac;
}

const FRACTIONS: [number, string][] = [
  [1 / 8, '⅛'], [1 / 4, '¼'], [1 / 3, '⅓'], [3 / 8, '⅜'], [1 / 2, '½'], [5 / 8, '⅝'], [2 / 3, '⅔'], [3 / 4, '¾'], [7 / 8, '⅞'],
];

export function formatNumber(n: number): string {
  if (n >= 10) return String(Math.round(n * 2) / 2).replace(/\.0$/, '');
  const whole = Math.floor(n + 1e-6);
  const rest = n - whole;
  if (rest < 0.06) return String(whole || (n > 0 ? '' : 0)) || '⅛';
  if (rest > 0.94) return String(whole + 1);
  let best = FRACTIONS[0];
  for (const f of FRACTIONS) if (Math.abs(f[0] - rest) < Math.abs(best[0] - rest)) best = f;
  return (whole ? whole + ' ' : '') + best[1];
}

/** Scale a quantity string. Text it cannot parse is returned unchanged. */
export function scaleQuantity(qty: string, factor: number): string {
  if (!qty) return '';
  const range = qty.split(/\s*(?:-|–|to)\s*/);
  const nums = range.map(parseOne);
  if (nums.some((n) => n == null)) return qty;
  return (nums as number[]).map((n) => formatNumber(n * factor)).join('–');
}
