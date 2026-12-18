/** Drink data shapes shared by the data pipeline (tools/) and the app. */
import type { Base } from './taxonomy';

export const STYLES = ['sour', 'highball', 'spirit-forward', 'sparkling', 'tiki', 'creamy', 'bitter', 'hot', 'shot', 'zero-proof'] as const;
export type Style = (typeof STYLES)[number];

export const STYLE_LABELS: Record<Style, string> = {
  sour: 'Sours',
  highball: 'Highballs',
  'spirit-forward': 'Spirit-forward',
  sparkling: 'Sparkling',
  tiki: 'Tiki & tropical',
  creamy: 'Creamy',
  bitter: 'Bitter',
  hot: 'Hot drinks',
  shot: 'Shots',
  'zero-proof': 'Zero-proof',
};

export const TECHS = ['shaken', 'stirred', 'built', 'blended', 'muddled', 'layered', 'special'] as const;
export type Tech = (typeof TECHS)[number];

export const TECH_LABELS: Record<Tech, string> = {
  shaken: 'Shaken',
  stirred: 'Stirred',
  built: 'Built in the glass',
  blended: 'Blended',
  muddled: 'Muddled',
  layered: 'Layered',
  special: 'Special equipment',
};

export const BASE_LABELS: Record<Base, string> = {
  gin: 'Gin',
  vodka: 'Vodka',
  rum: 'Rum & cachaça',
  agave: 'Tequila & mezcal',
  whiskey: 'Whiskey',
  brandy: 'Brandy',
  other: 'Other',
};

export const EFFORT_LABELS = ['', 'Easy', 'Moderate', 'Involved'] as const;

/** Strength in US standard drinks (14 g alcohol). */
export type Strength = 'zero' | 'light' | 'medium' | 'strong';
export const STRENGTH_LABELS: Record<Strength, string> = {
  zero: 'Zero-proof',
  light: 'Light',
  medium: 'Standard',
  strong: 'Strong',
};

export function strengthOf(stdDrinks: number): Strength {
  if (stdDrinks <= 0) return 'zero';
  if (stdDrinks < 1) return 'light';
  if (stdDrinks < 2) return 'medium';
  return 'strong';
}

/** [quantity, unit, text, acceptable ingredient IDs, optional?] */
export type LineRow = [number | null, string, string, number[], 0 | 1];

/** Compact row as stored in drinks.json. */
export interface DrinkRow {
  i: number;
  t: string;
  g: string;
  x?: string;
  m: string;
  l: LineRow[];
  b?: Base;
  s: Style[];
  k: Tech[];
  d: number;
  e: 1 | 2 | 3;
  f: number;
  r: number;
}

export interface DrinkFile {
  version: string;
  drinks: DrinkRow[];
}

export interface Line {
  qty: number | null;
  unit: string;
  text: string;
  ids: number[];
  optional: boolean;
}

export interface Drink {
  id: number;
  title: string;
  glass: string;
  garnish?: string;
  method: string;
  lines: Line[];
  /** One slot per required line; each slot lists acceptable IDs. */
  required: number[][];
  optional: number[];
  base?: Base;
  styles: Style[];
  techs: Tech[];
  stdDrinks: number;
  effort: 1 | 2 | 3;
  dietMask: number;
  rank: number;
}

export function decodeDrink(r: DrinkRow): Drink {
  const lines = r.l.map(([qty, unit, text, ids, opt]) => ({ qty, unit, text, ids, optional: opt === 1 }));
  return {
    id: r.i, title: r.t, glass: r.g, garnish: r.x, method: r.m, lines,
    required: lines.filter((l) => !l.optional && l.ids.length).map((l) => l.ids),
    optional: lines.filter((l) => l.optional).flatMap((l) => l.ids),
    base: r.b, styles: r.s, techs: r.k, stdDrinks: r.d, effort: r.e, dietMask: r.f, rank: r.r,
  };
}

/** One type per drink, for its icon and label. The most specific style wins. */
export type DrinkType = Style | 'cocktail';
const TYPE_ORDER: Style[] = ['zero-proof', 'hot', 'shot', 'tiki', 'sparkling', 'highball', 'creamy', 'sour', 'bitter', 'spirit-forward'];
export function drinkType(styles: readonly Style[]): DrinkType {
  return TYPE_ORDER.find((s) => styles.includes(s)) ?? 'cocktail';
}
export const TYPE_LABELS: Record<DrinkType, string> = {
  sour: 'Sour', highball: 'Highball', 'spirit-forward': 'Spirit-forward', sparkling: 'Sparkling', tiki: 'Tiki',
  creamy: 'Creamy', bitter: 'Bitter', hot: 'Hot', shot: 'Shot', 'zero-proof': 'Zero-proof', cocktail: 'Cocktail',
};

/** "Whiskey Sour (Difford's recipe)" → ["Whiskey Sour", "Difford's recipe"], so the variant can be shown quietly. */
export function splitTitle(title: string): [string, string | undefined] {
  const m = /^(.+?)\s*\(([^()]+)\)\s*$/.exec(title);
  return m ? [m[1], m[2]] : [title, undefined];
}
