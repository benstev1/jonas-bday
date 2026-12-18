import { strengthOf, type Strength, type Style, type Tech } from './drinks';
import type { MatchResult } from './match';
import { flagMask, type Base } from './taxonomy';
import { normalizeName } from './text';

export type Diet = 'no-egg' | 'no-dairy' | 'nut-free' | 'vegan';

export const DIET_LABELS: Record<Diet, string> = {
  'no-egg': 'No egg',
  'no-dairy': 'No dairy',
  'nut-free': 'Nut-free',
  vegan: 'Vegan',
};

const DIET_EXCLUDES: Record<Diet, number> = {
  'no-egg': flagMask(['egg']),
  'no-dairy': flagMask(['dairy']),
  'nut-free': flagMask(['nuts']),
  vegan: flagMask(['egg', 'dairy', 'honey']),
};

export interface Filters {
  bases: Base[];
  styles: Style[];
  strengths: Strength[];
  techs: Tech[];
  effort: number[];
  diets: Diet[];
  maxIngredients?: number;
  favoritesOnly?: boolean;
  query?: string;
}

export const EMPTY_FILTERS: Filters = { bases: [], styles: [], strengths: [], techs: [], effort: [], diets: [] };

export function activeFilterCount(f: Filters): number {
  return f.bases.length + f.styles.length + f.strengths.length + f.techs.length + f.effort.length + f.diets.length +
    (f.maxIngredients != null ? 1 : 0) + (f.favoritesOnly ? 1 : 0);
}

export function fitsDiet(dietMask: number, diet: Diet): boolean {
  return (dietMask & DIET_EXCLUDES[diet]) === 0;
}

export function applyFilters(
  results: MatchResult[], f: Filters,
  ctx: { favorites: Set<number>; hasBlender: boolean },
): MatchResult[] {
  const q = f.query ? normalizeName(f.query) : '';
  const qTokens = q ? q.split(' ') : [];
  return results.filter(({ drink: d }) => {
    if (!ctx.hasBlender && d.techs.includes('blended')) return false;
    if (f.bases.length && !(d.base && f.bases.includes(d.base))) return false;
    if (f.styles.length && !d.styles.some((s) => f.styles.includes(s))) return false;
    if (f.strengths.length && !f.strengths.includes(strengthOf(d.stdDrinks))) return false;
    if (f.techs.length && !d.techs.some((t) => f.techs.includes(t))) return false;
    if (f.effort.length && !f.effort.includes(d.effort)) return false;
    for (const diet of f.diets) if (!fitsDiet(d.dietMask, diet)) return false;
    if (f.maxIngredients != null && d.required.length > f.maxIngredients) return false;
    if (f.favoritesOnly && !ctx.favorites.has(d.id)) return false;
    if (qTokens.length) {
      const title = ' ' + normalizeName(d.title);
      if (!qTokens.every((t) => title.includes(' ' + t))) return false;
    }
    return true;
  });
}

export type SortKey = 'best' | 'fewest' | 'light' | 'strong' | 'az';

export const SORT_LABELS: Record<SortKey, string> = {
  best: 'Best match',
  fewest: 'Fewest ingredients',
  light: 'Lightest',
  strong: 'Strongest',
  az: 'A–Z',
};

/** Sorts a copy. "Best match" keeps the matcher's order (classics first). */
export function sortResults(results: MatchResult[], key: SortKey): MatchResult[] {
  const out = [...results];
  const by = (fn: (m: MatchResult) => number) => out.sort((a, b) => a.need.length - b.need.length || fn(a) - fn(b) || b.drink.rank - a.drink.rank);
  switch (key) {
    case 'fewest': return by((m) => m.drink.required.length);
    case 'light': return by((m) => m.drink.stdDrinks);
    case 'strong': return by((m) => -m.drink.stdDrinks);
    case 'az': return out.sort((a, b) => a.need.length - b.need.length || a.drink.title.localeCompare(b.drink.title));
    default: return out;
  }
}
