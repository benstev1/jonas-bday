/**
 * Text normalization shared by everything that turns free text into
 * ingredients: the taxonomy build, the recipe pipeline, manual search and the
 * receipt parser. Aliases and queries both pass through `normalizeTokens`, so
 * the rules only need to be consistent, not linguistically perfect.
 */

const INVARIANT = new Set([
  'molasses', 'swiss', 'hummus', 'couscous', 'asparagus', 'citrus', 'watercress',
  'lemongrass', 'schnapps', 'grits', 'bass', 'hass', 'series', 'species',
  'jus', 'angostura', 'pastis', 'campari', 'chartreuse', 'sambuca', 'byrrh', 'suze', 'kummel', 'cointreau', 'pimms', 'galliano', 'jagermeister', 'peychauds', 'regans', 'bitters',
]);

const IRREGULAR: Record<string, string> = {
  leaves: 'leaf', loaves: 'loaf', halves: 'half', knives: 'knife', calves: 'calf',
  cookies: 'cookie', brownies: 'brownie', veggies: 'veggie', smoothies: 'smoothie',
  pies: 'pie', chilies: 'chili', chillies: 'chilli', chiles: 'chile',
  cherries: 'cherry', berries: 'berry', anchovies: 'anchovy',
  tomatoes: 'tomato', potatoes: 'potato', mangoes: 'mango', avocados: 'avocado',
  radishes: 'radish', peaches: 'peach', sandwiches: 'sandwich', leave: 'leaf', chilis: 'chili',
  whisky: 'whiskey', whiskies: 'whiskey', puree: 'puree', purees: 'puree', curacao: 'curacao', pastis: 'pastis',
};

export function singular(token: string): string {
  if (token.length <= 3) return token;
  if (INVARIANT.has(token)) return token;
  const irregular = IRREGULAR[token];
  if (irregular) return irregular;
  if (/(ss|us)$/.test(token)) return token;
  if (token.endsWith('ies') && token.length > 4) return token.slice(0, -3) + 'y';
  if (token.endsWith('oes')) return token.slice(0, -2);
  if (/(ch|sh|ss|x|zz)es$/.test(token)) return token.slice(0, -2);
  if (token.endsWith('s')) return token.slice(0, -1);
  return token;
}

export function stripAccents(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '');
}

/** Lowercase, de-accent, drop punctuation and bare numbers, singularize. */
export function normalizeTokens(raw: string): string[] {
  const cleaned = stripAccents(raw.toLowerCase())
    .replace(/&/g, ' and ')
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9]+/g, ' ');
  const out: string[] = [];
  for (const t of cleaned.split(' ')) {
    if (!t || /^\d/.test(t)) continue;
    out.push(singular(t));
  }
  return out;
}

export function normalizeName(raw: string): string {
  return normalizeTokens(raw).join(' ');
}

/** Removes "(...)" groups, returning the text outside and the text inside. */
export function splitParens(raw: string): { outside: string; inside: string[] } {
  const inside: string[] = [];
  const outside = raw.replace(/\(([^)]*)\)/g, (_m, inner: string) => {
    inside.push(inner);
    return ' ';
  });
  return { outside, inside };
}

export function titleCase(s: string): string {
  return s.replace(/(^|[\s-])([a-z])/g, (_m, pre: string, ch: string) => pre + ch.toUpperCase());
}

export function capitalize(s: string): string {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}
