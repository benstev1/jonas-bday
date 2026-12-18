/**
 * Builds the app's data from the curated taxonomy and the Difford's Guide
 * dataset:
 *
 *   data/taxonomy/ingredients.txt, substitutions.txt, classics.txt
 *   data/raw/diffords.csv  (huggingface.co/datasets/erwanlc/cocktails_recipe)
 *     → app/src/data/taxonomy.json, app/src/data/substitutions.json
 *     → app/public/data/drinks.json
 *     → data/reports/*.txt
 *
 *   npm run data
 *
 * The dataset's brand-free column is not used: it maps anything containing
 * "gin" (ginger beer!) to gin. Ingredients are resolved from the branded text
 * with the same resolver the app uses.
 */
import { parse } from 'csv-parse/sync';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { strengthOf, type DrinkFile, type DrinkRow, type LineRow, type Style, type Tech } from '../app/src/domain/drinks.ts';
import { BASES, DIET_FLAGS, flagMask, Taxonomy, type Base, type DietFlag, type Ingredient, type TaxonomyData } from '../app/src/domain/taxonomy.ts';
import { normalizeName, splitParens, stripAccents } from '../app/src/domain/text.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const P = (p: string) => resolve(root, p);
const LOCK = P('data/taxonomy/ids.lock.json');

function fail(msg: string): never {
  console.error('build-data: ' + msg);
  process.exit(1);
}

// ---------------------------------------------------------------- taxonomy
interface Draft {
  name: string;
  parentName?: string;
  cat: string;
  aliases: string[];
  flags: Set<DietFlag>;
  removed: Set<DietFlag>;
  staple: boolean;
  suggest: boolean;
  base?: Base;
  abv?: number;
  bottle: boolean;
  perishable: boolean;
  yieldNames: string[];
  auto: boolean;
  line: number;
}

function applyFlags(d: Draft, text: string, line: number) {
  for (const tok of text.split(/\s+/).filter(Boolean)) {
    if (tok === 'staple') d.staple = true;
    else if (tok === 'suggest') d.suggest = true;
    else if (tok === 'bottle') d.bottle = true;
    else if (tok === 'perishable') d.perishable = true;
    else if (tok.startsWith('base:')) {
      const b = tok.slice(5) as Base;
      if (!BASES.includes(b)) fail(`ingredients.txt:${line}: unknown base "${b}"`);
      d.base = b;
    } else if (tok.startsWith('abv:')) d.abv = Number(tok.slice(4));
    else if (tok.startsWith('+') || tok.startsWith('-')) {
      const f = tok.slice(1) as DietFlag;
      if (!DIET_FLAGS.includes(f)) fail(`ingredients.txt:${line}: unknown diet flag "${tok}"`);
      if (tok[0] === '+') { d.flags.add(f); d.removed.delete(f); } else { d.flags.delete(f); d.removed.add(f); }
    } else fail(`ingredients.txt:${line}: unknown flag "${tok}"`);
  }
}

const categories: { key: string; label: string }[] = [];
const sectionFlags = new Map<string, string>();
const drafts: Draft[] = [];
{
  let cat = '';
  readFileSync(P('data/taxonomy/ingredients.txt'), 'utf8').split('\n').forEach((raw, i) => {
    const line = raw.trim();
    if (!line || line.startsWith('#')) return;
    const parts = line.split('|').map((p) => p.trim());
    if (line.startsWith('@')) {
      cat = parts[0].slice(1).trim();
      categories.push({ key: cat, label: parts[1] ?? cat });
      sectionFlags.set(cat, parts[2] ?? '');
      return;
    }
    if (!cat) fail(`ingredients.txt:${i + 1}: ingredient before any @ section`);
    const [name, parentName] = parts[0].split('<').map((p) => p.trim());
    const d: Draft = {
      name, parentName: parentName || undefined, cat,
      aliases: (parts[1] ?? '').split(';').map((a) => a.trim()).filter(Boolean),
      flags: new Set(), removed: new Set(), staple: false, suggest: false, bottle: false, perishable: false,
      yieldNames: (parts[3] ?? '').replace(/^yields:\s*/, '').split(';').map((y) => y.trim()).filter(Boolean),
      auto: false, line: i + 1,
    };
    applyFlags(d, sectionFlags.get(cat) ?? '', i + 1);
    applyFlags(d, parts[2] ?? '', i + 1);
    drafts.push(d);
  });
}

const byName = new Map<string, Draft>();
for (const d of drafts) {
  if (byName.has(d.name)) fail(`duplicate ingredient "${d.name}" (lines ${byName.get(d.name)!.line} and ${d.line})`);
  byName.set(d.name, d);
}
for (const d of drafts) {
  if (d.parentName && !byName.has(d.parentName)) fail(`ingredients.txt:${d.line}: unknown parent "${d.parentName}"`);
  for (const y of d.yieldNames) if (!byName.has(y)) fail(`ingredients.txt:${d.line}: unknown yield "${y}"`);
}
const warnings: string[] = [];
{
  const owner = new Map<string, string>();
  for (const d of drafts) {
    const key = normalizeName(d.name);
    if (owner.has(key)) fail(`"${owner.get(key)}" and "${d.name}" normalize to the same key "${key}"`);
    owner.set(key, d.name);
  }
  for (const d of drafts) {
    d.aliases = d.aliases.filter((a) => {
      const key = normalizeName(a);
      const prev = owner.get(key);
      if (!key) return false;
      if (prev && prev !== d.name) { warnings.push(`alias "${a}" of ${d.name} already belongs to ${prev}`); return false; }
      owner.set(key, d.name);
      return prev !== d.name;
    });
  }
}

const lock: Record<string, number> = existsSync(LOCK) ? JSON.parse(readFileSync(LOCK, 'utf8')) : {};
let nextId = Math.max(0, ...Object.values(lock)) + 1;
const idFor = (name: string) => (lock[name] ??= nextId++);

function effectiveFlags(d: Draft, depth = 0): Set<DietFlag> {
  const out = new Set<DietFlag>(d.flags);
  if (d.parentName && depth < 10) for (const f of effectiveFlags(byName.get(d.parentName)!, depth + 1)) if (!d.removed.has(f)) out.add(f);
  return out;
}

function toIngredient(d: Draft): Ingredient {
  const parent = d.parentName ? byName.get(d.parentName) : undefined;
  return {
    id: idFor(d.name), name: d.name, cat: d.cat,
    ...(parent ? { parent: idFor(parent.name) } : {}),
    aliases: d.aliases,
    flags: DIET_FLAGS.filter((f) => effectiveFlags(d).has(f)),
    ...(d.staple ? { staple: true } : {}),
    ...(d.suggest ? { suggest: true } : {}),
    ...((d.base ?? parent?.base) ? { base: d.base ?? parent?.base } : {}),
    ...(d.abv != null ? { abv: d.abv } : {}),
    ...(d.bottle ? { bottle: true } : {}),
    ...(d.perishable ? { perishable: true } : {}),
    ...(d.yieldNames.length ? { yields: d.yieldNames.map(idFor) } : {}),
    ...(d.auto ? { auto: true } : {}),
  };
}

const curated = new Taxonomy({ version: 1, categories, ingredients: drafts.map(toIngredient) });

// ---------------------------------------------------------------- dataset
const CSV = P('data/raw/diffords.csv');
if (!existsSync(CSV)) fail(`missing ${CSV}. Download it with the command in README.md`);
const rows = parse(readFileSync(CSV, 'utf8'), { columns: true, skip_empty_lines: true }) as Record<string, string>[];

/** Parses the dataset's Python-style list: [['4.5 cl', 'Rutte Dry Gin'], ...]. */
function parsePyList(s: string): [string, string][] {
  const strings: string[] = [];
  const re = /'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s))) strings.push((m[1] ?? m[2]).replace(/\\(['"\\])/g, '$1').replace(/\\xa0/g, ' '));
  const out: [string, string][] = [];
  for (let i = 0; i + 1 < strings.length; i += 2) out.push([strings[i], strings[i + 1]]);
  return out;
}

/** Display name for an ingredient the taxonomy doesn't know: the text without "(…)". */
function cleanName(text: string): string {
  return splitParens(text).outside.replace(/\s+/g, ' ').replace(/\s+,/g, ',').trim();
}

function guessCategory(text: string): { cat: string; flags: string } {
  const t = stripAccents(text.toLowerCase());
  const rules: [RegExp, string][] = [
    [/ginger (ale|beer)/, 'mixers'],
    [/bitters?\b(?!.*liqueur)/, 'bitters'],
    [/liqueur|schnapps|creme de|amaro|aperitivo|cordial liqueur|punsch|ratafia|guignolet/, 'liqueurs'],
    [/syrup|cordial|honey|sugar|nectar|saccharum|shrub|jam|preserve|marmalade|curd/, 'syrups'],
    [/juice|puree|purée/, 'juices'],
    [/vermouth|sherry|port\b|madeira|wine|champagne|prosecco|cava|spumante|quinquina|aromati[sz]ed|chinato|americano|lillet|marsala|moscatel|pineau|sake|mead|umeshu/, 'wine'],
    [/\bbeer|(?<!ginger )\bale\b|\blager|\bstout\b|\bporter\b|\bcider|\bipa\b/, 'beer'],
    [/rum|rhum|\bgin\b|genever|vodka|whisk|bourbon|scotch|brandy|cognac|armagnac|calvados|tequila|mezcal|eau-de-vie|eau de vie|grappa|pisco|spirit|absinthe|aquavit|akvavit|poitin|poitín|arrack|shochu|soju|baijiu|slivovitz|tsipouro|singani|clairin/, 'spirits'],
    [/soda|tonic|cola|lemonade|kombucha|energy drink|water|tea\b|coffee|espresso/, 'mixers'],
    [/cream|milk|yog|butter|ice-cream|ice cream|mascarpone|cheese/, 'dairy'],
    [/salt|pepper|sauce|vinegar|cinnamon|clove|anise|nutmeg|cardamom|seed|extract|powder|spice|wasabi|mustard|oil|brine/, 'pantry'],
  ];
  for (const [re, cat] of rules) if (re.test(t)) return { cat, flags: sectionFlags.get(cat) ?? '' };
  return { cat: 'fresh', flags: sectionFlags.get('fresh') ?? '' };
}

const autoDrafts = new Map<string, Draft>();
function autoIngredient(text: string): number {
  const name = cleanName(text);
  const key = normalizeName(name);
  let d = autoDrafts.get(key);
  if (!d) {
    const { cat, flags } = guessCategory(name);
    d = {
      name, cat, aliases: [], flags: new Set(), removed: new Set(), staple: false, suggest: false,
      bottle: false, perishable: false, yieldNames: [], auto: true, line: 0,
    };
    applyFlags(d, flags, 0);
    if (/\bsyrup|\bcordial/i.test(name) && cat === 'syrups') d.flags.delete('alcohol');
    if (/egg/i.test(name)) d.flags.add('egg');
    autoDrafts.set(key, d);
  }
  return idFor(d.name);
}

// Quantities: "4.5 cl", "2 dash", "Top up with", "1 fresh", "1⁄2 spoon".
function parseAmount(raw: string): { qty: number | null; unit: string } {
  const s = raw.trim().replace(/⁄/g, '/');
  if (/^top up/i.test(s)) return { qty: null, unit: 'top' };
  if (/^fill glass/i.test(s)) return { qty: null, unit: 'top' };
  const m = s.match(/^(\d+(?:\.\d+)?)?\s*(?:(\d+)\/(\d+))?\s*(.*)$/);
  if (!m || (m[1] == null && m[2] == null)) return { qty: null, unit: s.toLowerCase() };
  const qty = (m[1] ? Number(m[1]) : 0) + (m[2] ? Number(m[2]) / Number(m[3]) : 0);
  let unit = m[4].toLowerCase().replace(/\(.*\)/, '').trim();
  if (unit === 'drops') unit = 'drop';
  if (unit === 'dash dash') unit = 'dash';
  return { qty, unit };
}

/** Approximate volume in cl, for strength estimates. */
function volumeCl(qty: number | null, unit: string): number {
  if (unit === 'top') return 10;
  if (qty == null) return 0;
  switch (unit) {
    case 'cl': return qty;
    case 'ml': return qty / 10;
    case 'dash': return qty * 0.08;
    case 'drop': return qty * 0.005;
    case 'spoon': return qty * 0.5;
    case 'splash': return qty * 0.5;
    case 'float': return qty * 1;
    default: return 0;
  }
}

// ---------------------------------------------------------------- classics
const classics = new Map<string, number>();
{
  let weight = 0;
  for (const raw of readFileSync(P('data/taxonomy/classics.txt'), 'utf8').split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    if (line === '@ strong') { weight = 1000; continue; }
    if (line === '@ medium') { weight = 500; continue; }
    const key = titleKey(line);
    if (!classics.has(key)) classics.set(key, weight);
  }
}
function titleKey(t: string): string {
  return stripAccents(t.toLowerCase()).replace(/&/g, ' and ').replace(/\(.*?\)/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ').replace(/\bcocktail\b\s*$/, '').replace(/\s+/g, ' ').trim();
}
function classicWeight(title: string): number {
  const key = titleKey(title);
  const exact = classics.get(key);
  if (exact != null) return exact;
  // "Margarita on the rocks", "Daiquiri No 1": a close variation.
  const words = key.split(' ');
  for (let n = words.length - 1; n >= 1 && n >= words.length - 3; n--) {
    const w = classics.get(words.slice(0, n).join(' '));
    if (w != null) return w * 0.6;
  }
  return 0;
}

// ---------------------------------------------------------------- drinks
interface Pending {
  title: string; glass: string; garnish?: string; method: string;
  lines: { qty: number | null; unit: string; text: string; ids: number[]; optional: boolean }[];
}
const pending: Pending[] = [];
const seen = new Set<string>();
let skippedSpecial = 0;
let duplicates = 0;
const resolvedVia = new Map<string, number>();

for (const row of rows) {
  const items = parsePyList(row.ingredients ?? '');
  if (!items.length) continue;
  if (items.some(([, text]) => /special ingredient/i.test(text))) { skippedSpecial++; continue; }
  const lines = items.map(([amount, text]) => {
    const { qty, unit } = parseAmount(amount);
    const optional = /\(optional\)/i.test(text) || /\bomit\b/i.test(text);
    let ids = curated.resolvePhrase(text);
    if (ids) resolvedVia.set(cleanName(text), ids[0]);
    else ids = [autoIngredient(text)];
    return { qty, unit, text: cleanName(text), ids, optional };
  });
  const key = row.title + '|' + JSON.stringify(lines.map((l) => [l.qty, l.unit, l.text]));
  if (seen.has(key)) { duplicates++; continue; }
  seen.add(key);
  pending.push({ title: row.title.trim().replace(/\(\s+/g, '(').replace(/\s+\)/g, ')').replace(/\s{2,}/g, ' '), glass: (row.glass ?? '').trim(), garnish: row.garnish?.trim() || undefined, method: (row.recipe ?? '').trim(), lines });
}

// Final taxonomy: curated + automatic entries, with usage counts.
const allDrafts = [...drafts, ...autoDrafts.values()];
for (const d of autoDrafts.values()) byName.set(d.name, d);
const ingredients = allDrafts.map(toIngredient);
const uses = new Map<number, number>();
const tax = new Taxonomy({ version: 1, categories, ingredients });
for (const p of pending) {
  const counted = new Set<number>();
  for (const l of p.lines) for (const id of l.ids) for (const x of [id, ...tax.ancestors(id)]) counted.add(x);
  for (const id of counted) uses.set(id, (uses.get(id) ?? 0) + 1);
}
for (const ing of ingredients) {
  const n = uses.get(ing.id);
  if (n) ing.uses = n;
}

const idOf = (name: string) => {
  const id = lock[name];
  if (id == null || !byName.has(name)) fail(`unknown ingredient "${name}"`);
  return id;
};
const has = (name: string) => byName.has(name);
const set = (...names: string[]) => new Set(names.filter(has).map(idOf));
const CITRUS = set('lemon juice', 'lime juice', 'lemon', 'lime', 'grapefruit juice', 'yuzu juice');
const JUICES = new Set(ingredients.filter((i) => i.cat === 'juices').map((i) => i.id));
const CARBONATED = set('soda water', 'tonic water', 'ginger beer', 'ginger ale', 'cola', 'lemon-lime soda', 'lemonade', 'grapefruit soda', 'bitter lemon');
const SPARKLING = new Set([idOf('sparkling wine'), ...ingredients.filter((i) => tax.ancestors(i.id).includes(idOf('sparkling wine'))).map((i) => i.id)]);
const CREAMY = new Set([...ingredients.filter((i) => i.cat === 'dairy').map((i) => i.id), ...set('egg yolk', 'egg', 'Irish cream liqueur', 'advocaat', 'cream of coconut', 'coconut milk')]);
const BITTER = new Set([...set('Campari', 'Aperol', 'Suze', 'Amer Picon', 'amaro'), ...ingredients.filter((i) => tax.ancestors(i.id).includes(idOf('amaro'))).map((i) => i.id)]);
const TIKI_SIGNS = set('orgeat', 'falernum', 'allspice dram', 'passion fruit syrup', 'passion fruit purée', 'cream of coconut', 'pineapple juice');
const EGGY = set('egg white', 'egg yolk', 'egg', 'aquafaba');
const SWEET = new Set(ingredients.filter((i) => i.cat === 'syrups' || i.cat === 'liqueurs').map((i) => i.id));

function abvOf(id: number): number {
  const ing = tax.get(id);
  if (!ing) return 0;
  if (ing.abv != null) return ing.abv;
  for (const a of tax.ancestors(id)) { const p = tax.get(a); if (p?.abv != null) return p.abv; }
  return 0;
}

const DILUTION: Partial<Record<Tech, number>> = { shaken: 0.3, stirred: 0.25, blended: 0.5, built: 0.15 };

const drinkRows: DrinkRow[] = [];
const usedIds = new Set<number>();
const effortScores: number[] = [];
for (const p of pending) {
  const method = p.method;
  const techs: Tech[] = [];
  if (/\bSHAKE|\bDRY SHAKE|\bshake\b/.test(method)) techs.push('shaken');
  if (/\bSTIR\b|\bstir with ice\b|\bTHROW/.test(method) && !techs.includes('shaken')) techs.push('stirred');
  if (/\bBLEND|\bblender\b/.test(method)) techs.push('blended');
  if (/\bMUDDLE|\bmuddle\b/.test(method)) techs.push('muddled');
  if (/\bLAYER|\bFLOAT\b|\bfloat\b/.test(method)) techs.push('layered');
  if (/\bPOUR\b|\bBUILD\b|\bTOP\b|\bCHURN\b|\bSWIZZLE\b|\bADD\b/.test(method) && !techs.some((t) => t === 'shaken' || t === 'stirred' || t === 'blended')) techs.push('built');
  if (/siphon|nitrous|CHARGE|sous vide|rotovap|centrifug|liquid nitrogen|dehydrat|smoking gun|vacuum/i.test(method)) techs.push('special');

  const all = p.lines.flatMap((l) => l.ids);
  const anyOf = (s: Set<number>) => all.some((id) => s.has(id) || tax.ancestors(id).some((a) => s.has(a)));
  const juiceCount = new Set(all.filter((id) => JUICES.has(id))).size;
  let alcohol = 0;
  let volume = 0;
  for (const l of p.lines) {
    if (l.optional) continue;
    const v = volumeCl(l.qty, l.unit);
    volume += v;
    alcohol += (v * abvOf(l.ids[0])) / 100;
  }
  const dil = Math.max(...techs.map((t) => DILUTION[t] ?? 0), 0);
  const stdDrinks = Math.round((alcohol / 1.774) * 10) / 10;

  const styles: Style[] = [];
  const shot = /shot/i.test(p.glass);
  const hot = /\bhot\b|boiling|\bHEAT\b|warm(ed)? /i.test(p.lines.map((l) => l.text).join(' ') + ' ' + method) && !/hot (pepper|sauce|chili)/i.test(p.lines.map((l) => l.text).join(' '));
  const carbonated = anyOf(CARBONATED);
  const sparkling = anyOf(SPARKLING);
  const citrus = anyOf(CITRUS);
  if (alcohol === 0) styles.push('zero-proof');
  if (shot) styles.push('shot');
  if (hot) styles.push('hot');
  if (sparkling) styles.push('sparkling');
  const highball = carbonated && !sparkling && juiceCount <= 1 && !anyOf(EGGY) && !shot;
  if (highball) styles.push('highball');
  if (citrus && all.some((id) => SWEET.has(id)) && !highball && !shot) styles.push('sour');
  if (anyOf(CREAMY)) styles.push('creamy');
  if (anyOf(BITTER)) styles.push('bitter');
  const base = (() => {
    let best: Base | undefined;
    let bestVol = 0;
    for (const l of p.lines) {
      const b = tax.get(l.ids[0])?.base ?? tax.ancestors(l.ids[0]).map((a) => tax.get(a)?.base).find(Boolean);
      const v = volumeCl(l.qty, l.unit) || 0.01;
      if (b && v > bestVol) { best = b; bestVol = v; }
    }
    return best;
  })();
  if (base === 'rum' && (anyOf(TIKI_SIGNS) || juiceCount >= 2)) styles.push('tiki');
  if (!citrus && juiceCount === 0 && !carbonated && !sparkling && !anyOf(CREAMY) && techs.includes('stirred')) styles.push('spirit-forward');

  let dietMask = 0;
  for (const id of all) dietMask |= flagMask(tax.get(id)?.flags ?? []);
  if (alcohol === 0) dietMask &= ~flagMask(['alcohol']);

  const effortScore = p.lines.length + (techs.includes('muddled') ? 2 : 0) + (anyOf(EGGY) ? 2 : 0) + (techs.includes('blended') ? 2 : 0)
    + (techs.includes('layered') ? 2 : 0) + (techs.includes('special') ? 6 : 0) + p.lines.filter((l) => tax.get(l.ids[0])?.auto).length;
  effortScores.push(effortScore);

  // Rank: classics first, then drinks made from common ingredients.
  const required = p.lines.filter((l) => !l.optional);
  const commonness = required.length ? required.reduce((s, l) => s + Math.log2((uses.get(l.ids[0]) ?? 0) + 1), 0) / required.length : 0;
  const rare = required.some((l) => (uses.get(l.ids[0]) ?? 0) < 5) ? 60 : 0;
  const canonical = /difford's recipe|\(classic/i.test(p.title) ? 40 : 0;
  const rank = Math.round(classicWeight(p.title) + commonness * 20 + canonical - rare - Math.max(0, required.length - 6) * 10 - (techs.includes('special') ? 80 : 0));

  let id = hash(p.title + '|' + p.lines.map((l) => l.text).join('|'));
  while (usedIds.has(id)) id = (id + 1) >>> 0;
  usedIds.add(id);

  const l: LineRow[] = p.lines.map((x) => [x.qty, x.unit, x.text, x.ids, x.optional ? 1 : 0]);
  drinkRows.push({
    i: id, t: p.title, g: p.glass, ...(p.garnish ? { x: p.garnish } : {}), m: method, l,
    ...(base ? { b: base } : {}), s: styles, k: techs, d: stdDrinks, e: 1, f: dietMask, r: rank,
  });
  void dil;
  void volume;
}

// Effort buckets at the 40th and 80th percentile.
{
  const sorted = [...effortScores].sort((a, b) => a - b);
  const p40 = sorted[Math.floor(sorted.length * 0.4)];
  const p80 = sorted[Math.floor(sorted.length * 0.8)];
  drinkRows.forEach((d, i) => { d.e = effortScores[i] <= p40 ? 1 : effortScores[i] <= p80 ? 2 : 3; });
}
drinkRows.sort((a, b) => b.r - a.r || a.t.localeCompare(b.t));

function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}

// ---------------------------------------------------------------- substitutions
const substitutions: { for: number; use: number[]; q: 'good' | 'ok'; kind: 'make' | 'swap'; note?: string }[] = [];
readFileSync(P('data/taxonomy/substitutions.txt'), 'utf8').split('\n').forEach((raw, i) => {
  const text = raw.trim();
  if (!text || text.startsWith('#')) return;
  const [rule, quality = 'ok', note] = text.split('|').map((p) => p.trim());
  const kind = rule.includes('<=') ? 'make' : 'swap';
  const [missing, uses] = rule.split(kind === 'make' ? '<=' : '<-').map((p) => p.trim());
  if (!uses) fail(`substitutions.txt:${i + 1}: expected "missing <- use" or "missing <= use"`);
  if (quality !== 'good' && quality !== 'ok') fail(`substitutions.txt:${i + 1}: quality must be good or ok`);
  const where = (n: string) => { if (!has(n.trim())) fail(`substitutions.txt:${i + 1}: unknown ingredient "${n.trim()}"`); return idOf(n.trim()); };
  substitutions.push({ for: where(missing), use: uses.split('+').map(where), q: quality, kind, ...(note ? { note } : {}) });
});

// ---------------------------------------------------------------- write
writeFileSync(LOCK, JSON.stringify(lock, null, 1) + '\n');
mkdirSync(P('app/src/data'), { recursive: true });
mkdirSync(P('app/public/data'), { recursive: true });
mkdirSync(P('data/reports'), { recursive: true });
const taxonomyData: TaxonomyData = { version: 1, categories, ingredients };
writeFileSync(P('app/src/data/taxonomy.json'), JSON.stringify(taxonomyData) + '\n');
writeFileSync(P('app/src/data/substitutions.json'), JSON.stringify(substitutions) + '\n');
const file: DrinkFile = { version: new Date().toISOString().slice(0, 10), drinks: drinkRows };
writeFileSync(P('app/public/data/drinks.json'), JSON.stringify(file));

// Reports: what the automatic entries are, and how text was resolved.
const autoUse = [...autoDrafts.values()].map((d) => ({ d, n: uses.get(lock[d.name]) ?? 0 })).sort((a, b) => b.n - a.n);
writeFileSync(P('data/reports/auto-ingredients.txt'),
  `Ingredients added automatically (not in ingredients.txt), by number of drinks.\nCurate the top ones into ingredients.txt.\n\n` +
  autoUse.map(({ d, n }) => `${String(n).padStart(4)}  ${d.cat.padEnd(9)} ${d.name}`).join('\n') + '\n');
writeFileSync(P('data/reports/mapping-audit.txt'),
  `Dataset text → curated ingredient. Skim for wrong matches.\n\n` +
  [...resolvedVia.entries()].sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0]))
    .map(([text, id]) => `${tax.name(id).padEnd(28)} ← ${text}`).join('\n') + '\n');

const strengths = drinkRows.reduce((acc, d) => { const s = strengthOf(d.d); acc[s] = (acc[s] ?? 0) + 1; return acc; }, {} as Record<string, number>);
console.log(`build-data: ${ingredients.length} ingredients (${drafts.length} curated, ${autoDrafts.size} automatic), ${substitutions.length} rules`);
console.log(`build-data: ${drinkRows.length} drinks (${skippedSpecial} skipped for house-made "special ingredients", ${duplicates} duplicates)`);
console.log(`build-data: strength ${JSON.stringify(strengths)}; top ranked: ${drinkRows.slice(0, 12).map((d) => d.t).join(', ')}`);
if (warnings.length) { console.log(`build-data: ${warnings.length} warnings`); for (const w of warnings) console.log('  ' + w); }
