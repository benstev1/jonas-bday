import { normalizeName, normalizeTokens, splitParens } from './text';

export type DietFlag = 'alcohol' | 'dairy' | 'egg' | 'nuts' | 'honey' | 'gluten';
export const DIET_FLAGS: DietFlag[] = ['alcohol', 'dairy', 'egg', 'nuts', 'honey', 'gluten'];

export function flagMask(flags: DietFlag[]): number {
  let m = 0;
  for (const f of flags) m |= 1 << DIET_FLAGS.indexOf(f);
  return m;
}

export type Base = 'gin' | 'vodka' | 'rum' | 'agave' | 'whiskey' | 'brandy' | 'other';
export const BASES: Base[] = ['gin', 'vodka', 'rum', 'agave', 'whiskey', 'brandy', 'other'];

export interface Ingredient {
  id: number;
  name: string;
  cat: string;
  parent?: number;
  aliases: string[];
  flags: DietFlag[];
  staple?: boolean;
  suggest?: boolean;
  base?: Base;
  abv?: number;
  /** Buying it means buying a whole bottle. */
  bottle?: boolean;
  perishable?: boolean;
  /** Owning this also counts as owning these: a lime yields lime juice. */
  yields?: number[];
  /** Added automatically from the drink data rather than curated. */
  auto?: boolean;
  /** How many drinks use it. */
  uses?: number;
}

export interface TaxonomyData {
  version: number;
  categories: { key: string; label: string }[];
  ingredients: Ingredient[];
}

/** Descriptors that never change which ingredient is meant. */
const DESCRIPTORS = new Set(
  (
    'fresh freshly squeezed pressed extracted chopped diced sliced cubed halved quartered peeled seeded pitted ' +
    'trimmed chilled cold warm hot large medium small ripe raw organic pure real good best homemade plain ' +
    'optional garnish to taste of the a an for your favorite choice about each per cut into strip crushed torn ' +
    'whole destoned stoned hulled seedless sweetened unsweetened dried frozen ground grated'
  ).split(' '),
);

/**
 * Words that are too generic to identify an ingredient on their own inside a
 * longer phrase: "peach liqueur" must not become "liqueur", and "coconut
 * water" must not become "water". They still match when they are the whole
 * text ("Salt", "Honey").
 */
const WEAK = new Set(
  (
    'water juice syrup liqueur sugar wine beer soda cream milk tea coffee bitter vermouth sherry port schnapps ' +
    'cordial honey lemon lime orange grapefruit apple pear peach cherry banana pineapple coconut mint ginger ' +
    'cucumber raspberry strawberry blackberry blueberry mango melon watermelon passion fruit almond hazelnut ' +
    'rose lavender elderflower chili pepper salt vanilla chocolate cinnamon egg ice spirit eau de vie cacao menthe ' +
    'cassis apricot plum fig grape tomato celery basil rosemary thyme sage clove nutmeg cardamom anise olive ' +
    'red white green black blue pink yellow dark light gold dry sweet sour spiced aged old year rich simple ' +
    'tonic ale lager cider punch rum bitters'
  ).split(' '),
);
/** "rum" is weak (coconut rum, rum liqueur) but fine as the last word: "Havana Club rum". */
const HEAD_OK = new Set(['rum']);

/**
 * Flavor words. A partial match is rejected when one of these is left
 * outside it: "Apple sugar syrup" is not simple syrup, "Basil infused vodka"
 * is not plain vodka.
 */
const FLAVOR = new Set(
  (
    'apple banana cherry honey vanilla chocolate coffee peach raspberry pepper chili chilli cucumber mint ginger ' +
    'lemon lime orange grapefruit coconut caramel cinnamon hazelnut almond pistachio rose lavender jasmine hibiscus ' +
    'tea earl grey rhubarb fig kiwi lychee pineapple mango passion strawberry blackberry blueberry blackcurrant ' +
    'cassis plum damson pear apricot melon watermelon cola gingerbread raisin basil rosemary thyme sage cardamom ' +
    'clove anise smoked infused flavoured flavored washed butter peanut salted toffee cocoa cacao cranberry ' +
    'pomegranate grape tomato celery beetroot carrot pumpkin maple chai matcha yuzu elderflower violet pandan ' +
    'lapsang souchong tarragon cannelle lemongrass saffron truffle bacon sesame walnut pecan macadamia cucumber jalapeno habanero espresso mocha marshmallow'
  ).split(' '),
);

/** The last word of an ingredient's text names its kind; a match must agree. */
const HEAD_CATS: Record<string, string[]> = {
  bitters: ['bitters'],
  liqueur: ['liqueurs'],
  schnapps: ['liqueurs'],
  syrup: ['syrups'],
  cordial: ['syrups'],
  juice: ['juices', 'fresh'],
  puree: ['juices', 'fresh'],
  tea: ['mixers'],
  wine: ['wine'],
  vermouth: ['wine'],
  beer: ['beer'],
  vodka: ['spirits'],
  gin: ['spirits'],
  rum: ['spirits', 'liqueurs'],
  whiskey: ['spirits'],
  tequila: ['spirits'],
  brandy: ['spirits', 'liqueurs'],
  soda: ['mixers'],
};

export interface SearchHit {
  id: number;
  via?: string;
}

export class Taxonomy {
  readonly ingredients: Ingredient[];
  readonly categories: { key: string; label: string }[];
  private byId = new Map<number, Ingredient>();
  private alias = new Map<string, number>();
  private ancestorsCache = new Map<number, number[]>();
  private searchRows: { id: number; text: string; norm: string; isName: boolean }[] = [];
  private maxAliasLen = 1;

  constructor(data: TaxonomyData) {
    this.ingredients = data.ingredients;
    this.categories = data.categories;
    for (const ing of data.ingredients) this.byId.set(ing.id, ing);
    for (const ing of data.ingredients) {
      const key = normalizeName(ing.name);
      if (key && !this.alias.has(key)) this.alias.set(key, ing.id);
      this.searchRows.push({ id: ing.id, text: ing.name, norm: key, isName: true });
    }
    for (const ing of data.ingredients) {
      for (const a of ing.aliases) {
        const key = normalizeName(a);
        if (!key) continue;
        if (!this.alias.has(key)) this.alias.set(key, ing.id);
        this.searchRows.push({ id: ing.id, text: a, norm: key, isName: false });
      }
    }
    for (const key of this.alias.keys()) this.maxAliasLen = Math.max(this.maxAliasLen, key.split(' ').length);
  }

  get(id: number): Ingredient | undefined {
    return this.byId.get(id);
  }

  name(id: number): string {
    return this.byId.get(id)?.name ?? `#${id}`;
  }

  /** Parent chain, nearest first. Does not include `id` itself. */
  ancestors(id: number): number[] {
    const cached = this.ancestorsCache.get(id);
    if (cached) return cached;
    const out: number[] = [];
    let cur = this.byId.get(id)?.parent;
    let guard = 0;
    while (cur != null && guard++ < 10) {
      out.push(cur);
      cur = this.byId.get(cur)?.parent;
    }
    this.ancestorsCache.set(id, out);
    return out;
  }

  /**
   * Everything the owned set can stand in for: each owned ingredient, what it
   * yields (lime → lime juice), and their ancestors. Owning bourbon satisfies
   * "whiskey"; owning generic whiskey does not satisfy "bourbon".
   */
  expandOwned(owned: Iterable<number>): Set<number> {
    const out = new Set<number>();
    const add = (id: number) => {
      out.add(id);
      for (const a of this.ancestors(id)) out.add(a);
    };
    for (const id of owned) {
      add(id);
      for (const y of this.byId.get(id)?.yields ?? []) add(y);
    }
    return out;
  }

  lookup(normalized: string): number | undefined {
    return this.alias.get(normalized);
  }

  /** One phrase, no alternatives. */
  private resolveOne(text: string): number | undefined {
    const tokens = normalizeTokens(text);
    if (!tokens.length) return undefined;
    const whole = this.alias.get(tokens.join(' '));
    if (whole != null) return whole;
    const stripped = tokens.filter((t) => !DESCRIPTORS.has(t));
    if (stripped.length && stripped.length !== tokens.length) {
      const id = this.alias.get(stripped.join(' '));
      if (id != null) return id;
    }
    const head = tokens[tokens.length - 1];
    const accept = (id: number, start: number, end: number): boolean => {
      const ing = this.byId.get(id);
      if (!ing) return false;
      if (end < tokens.length && HEAD_CATS[head] && !HEAD_CATS[head].includes(ing.cat)) return false;
      const own = new Set(normalizeTokens(ing.name));
      for (let k = 0; k < tokens.length; k++) {
        if (k >= start && k < end) continue;
        if (FLAVOR.has(tokens[k]) && !own.has(tokens[k])) return false;
      }
      return true;
    };
    // Longest known phrase inside the text, earliest first:
    // "Bacardi Carta Blanca light rum" → "bacardi carta blanca".
    for (let n = Math.min(this.maxAliasLen, tokens.length - 1); n >= 2; n--) {
      for (let i = 0; i + n <= tokens.length; i++) {
        const id = this.alias.get(tokens.slice(i, i + n).join(' '));
        if (id != null && accept(id, i, i + n)) return id;
      }
    }
    // Single words: the most specific ingredient wins ("Scotch malt whisky" →
    // scotch, not whiskey), then the last word (usually the head noun).
    let best: { id: number; depth: number } | undefined;
    for (let i = tokens.length - 1; i >= 0; i--) {
      const t = tokens[i];
      if (WEAK.has(t) && !(HEAD_OK.has(t) && i === tokens.length - 1)) continue;
      const id = this.alias.get(t);
      if (id == null || !accept(id, i, i + 1)) continue;
      const depth = this.ancestors(id).length;
      if (!best || depth > best.depth) best = { id, depth };
    }
    return best?.id;
  }

  /**
   * Resolve dataset or pasted ingredient text to a slot: the acceptable
   * ingredient IDs ("lemon or lime juice" gives two). Undefined if the main
   * phrase is unknown. "X or other Y" names one thing, not alternatives.
   */
  resolvePhrase(raw: string): number[] | undefined {
    const { outside } = splitParens(raw);
    const text = outside.replace(/\be\.g\..*$/i, ' ').replace(/[–—]/g, ' ');
    const parts = /\bor other\b/i.test(text) ? [text] : text.split(/\s(?:or|\/)\s/i);
    const ids: number[] = [];
    for (const [i, part] of parts.entries()) {
      const id = this.resolveOne(part);
      if (id == null) {
        if (i > 0) continue;
        // "Tangerine / Mandarin / Clementine juice": the parts don't stand alone.
        const whole = parts.length > 1 ? this.resolveOne(text) : undefined;
        return whole == null ? undefined : [whole];
      }
      if (!ids.includes(id)) ids.push(id);
    }
    return ids;
  }

  /** Type-ahead search over names and aliases. */
  search(query: string, limit = 20): SearchHit[] {
    const q = normalizeName(query);
    if (!q) return [];
    const scored = new Map<number, { score: number; via?: string }>();
    for (const row of this.searchRows) {
      let score = 0;
      if (row.norm === q) score = 100;
      else if (row.norm.startsWith(q)) score = 80;
      else if (row.norm.includes(' ' + q)) score = 60;
      else if (q.length >= 3 && row.norm.includes(q)) score = 40;
      if (!score) continue;
      if (row.isName) score += 10;
      const ing = this.byId.get(row.id);
      if (ing && !ing.auto) score += 8;
      score += Math.min(8, Math.log2((ing?.uses ?? 0) + 1));
      score -= Math.min(9, row.norm.length / 10);
      const prev = scored.get(row.id);
      if (!prev || score > prev.score) scored.set(row.id, { score, via: row.isName ? undefined : row.text });
    }
    return [...scored.entries()]
      .sort((a, b) => b[1].score - a[1].score || this.name(a[0]).localeCompare(this.name(b[0])))
      .slice(0, limit)
      .map(([id, v]) => ({ id, via: v.via }));
  }
}
