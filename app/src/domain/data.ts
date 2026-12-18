/** The compiled reference data, loaded once and shared. */
import substitutionsJson from '../data/substitutions.json';
import taxonomyJson from '../data/taxonomy.json';
import { Matcher, type SubstitutionRule } from './match';
import { Taxonomy, type TaxonomyData } from './taxonomy';

export const taxonomy = new Taxonomy(taxonomyJson as TaxonomyData);
export const substitutions = substitutionsJson as SubstitutionRule[];
export const matcher = new Matcher(taxonomy, substitutions);

/** Look up an ingredient ID by its canonical name. Throws on a typo. */
export function idOf(name: string): number {
  const id = taxonomy.ingredients.find((i) => i.name === name)?.id;
  if (id == null) throw new Error(`unknown ingredient: ${name}`);
  return id;
}

/** Umbrella entries that make odd checklist items: you own a white rum, not "rum". */
const GENERIC = new Set(['rum', 'sherry', 'port', 'sparkling wine', 'orange liqueur', 'apple brandy']);

/** The most-used curated ingredients in a section, for checklists. */
export function popular(cat: string, limit: number): number[] {
  return taxonomy.ingredients
    .filter((i) => i.cat === cat && !i.auto && !i.staple && !GENERIC.has(i.name) && (i.uses ?? 0) > 0)
    .sort((a, b) => (b.uses ?? 0) - (a.uses ?? 0))
    .slice(0, limit)
    .map((i) => i.id);
}
