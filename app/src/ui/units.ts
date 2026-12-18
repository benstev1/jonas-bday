/** Display of dataset amounts ("4.5 cl", "2 dash") in oz or ml, scaled. */
import { formatNumber } from './quantity';

export type Units = 'oz' | 'ml';

const PLURAL: Record<string, string> = {
  dash: 'dashes', drop: 'drops', spoon: 'barspoons', slice: 'slices', wedge: 'wedges', sprig: 'sprigs',
  leaf: 'leaves', cube: 'cubes', twist: 'twists', pinch: 'pinches', scoop: 'scoops', grind: 'grinds',
  segment: 'segments', ring: 'rings', inch: 'inches', gram: 'g', cupful: 'cupfuls', pint: 'pints', splash: 'splashes',
};
const SINGULAR: Record<string, string> = { spoon: 'barspoon', gram: 'g' };

function roundOz(oz: number): number {
  const step = oz >= 0.5 ? 0.25 : 0.125;
  return Math.max(0.125, Math.round(oz / step) * step);
}

function roundMl(ml: number): string {
  if (ml >= 20) return String(Math.round(ml / 5) * 5);
  if (ml >= 10) return String(Math.round(ml));
  return String(Math.round(ml * 2) / 2);
}

/** "1½ oz", "45 ml", "2 dashes", "Top up with", or "" when there's nothing to show. */
export function formatAmount(qty: number | null, unit: string, units: Units, scale = 1): string {
  if (unit === 'top') return 'Top up with';
  if (qty == null) return unit ? unit[0].toUpperCase() + unit.slice(1) : '';
  const q = qty * scale;
  if (unit === 'cl') return units === 'oz' ? `${formatNumber(roundOz(q / 3))} oz` : `${roundMl(q * 10)} ml`;
  if (unit === 'ml') return units === 'oz' ? `${formatNumber(roundOz(q / 30))} oz` : `${roundMl(q)} ml`;
  const n = formatNumber(q);
  if (!unit || unit === 'unit' || unit === 'fresh' || unit === 'whole') return n;
  const word = q > 1 ? PLURAL[unit] ?? unit : SINGULAR[unit] ?? unit;
  return `${n} ${word}`;
}
