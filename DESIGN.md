# Bar Cart: Design Document

*Working name. A cocktail recommender driven by what's actually in your bar. Adapted from Pantry Chef (`~/personal/recipe-recommender`), whose code it reuses heavily.*

Status: v1 built 2026-12-18 as a birthday gift (M0–M2 core plus favorites, see §15) · Owner: single user per install (personal app) · Derived from: Pantry Chef `DESIGN.md` including its §14 "As built" (see §14 here for the section-by-section cross-reference)

---

## 1. Overview

### 1.1 Goal
Tell me what I can mix right now with the bottles, mixers and fresh things I already have. When a drink is close, say exactly what to swap, what I can make from what's on hand (simple syrup from sugar), or the one or two things I'm missing.

### 1.2 Core loop
```
Stock the bar (checklist / search / paste a list) ─► Bar
                                                      │
          ┌───────────────────────────────────────────┘
          ▼
   Ready now (+ Almost there) ─► Filter ─► Read drink ─► "I made this"
                                                              │
                                      Bar ◄── "Ran out of anything?"
```

### 1.3 Non-goals (v1)
- **No grocery or shopping list of any kind.** Missing ingredients appear on the drink they belong to and nowhere else. They are never gathered across drinks, saved, shared or exported. (Pantry Chef listed a shopping list as a v2 idea. Here it is out entirely.)
- **No receipt scanning**, OCR, or the LLM that resolved receipt lines. A home bar is small and changes slowly, so it's entered by hand (§6.1).
- Quantity tracking. As in Pantry Chef, the bar records *presence* only: no fill levels, no cost.
- Drink photos, ratings, social features, multi-user sync, party or menu planning.
- Being distributed publicly (dataset licensing, §8.1).

### 1.4 Design principles
1. **Deterministic, no AI at runtime.** *(Changed.)* Pantry Chef used "AI last" for messy receipt text. Here every input is picked from the taxonomy, so nothing needs resolving. Matching, search, substitutions and filters are all dictionary and set lookups.
2. **One taxonomy.** *(Kept.)* One canonical ingredient list underpins entry, the data pipeline, matching, substitutions and filters (§5).
3. **Local-first.** *(Kept, stricter.)* Nothing leaves the phone.
4. **Every near miss explains itself.** *(New.)* Each "Almost there" card names the exact swap, the thing to make, or the missing item, with a quality note. It never says "2 missing" without saying which.

---

## 2. Decisions

| # | Decision | Choice | vs Pantry Chef | Consequence |
|---|----------|--------|----------------|-------------|
| D1 | Platform | **PWA**, installed via Safari *Add to Home Screen* | Kept | Same reasons: no Mac, no App Store. Android installs from Chrome too. See §3. |
| D2 | Drink data | **Bundled open dataset**: ~7k Difford's Guide drinks (Hugging Face), preprocessed once | Kept, new source | Offline, no per-use cost. Personal use only (§8.1). |
| D3 | AI usage | **None in the app** | Changed (was: small LLM for receipt lines) | No Worker, no API key, no spend cap to manage. |
| D4 | Storage | **Local-only**, single user per install | Kept | Export/import for backup (§9). |
| D5 | Ingredient input | **Checklist, search, and paste a list**. No receipts. | Changed | Drops the riskiest part of Pantry Chef (OCR + parsing). |
| D6 | Shopping | **No grocery/shopping list.** Missing items are shown per drink only. | Changed (your requirement) | See the interpretation note below. |
| D7 | Homemade components | **Count as Ready**, with a "prep" tag, when they can be made from what you own | New | A Daiquiri with sugar on hand is makeable tonight. Can be switched off in Settings (§6.3). |

> **Interpretation of "no grocery list".** I've read this as excluding both of Pantry Chef's grocery features: the grocery *receipt* import and the *shopping list* idea. The per-drink "Need: Campari" line stays, because you asked for a short list of additional ingredients per cocktail. It is information on that drink only, with no "add to list" button. If you meant only one of the two, the other is easy to restore.

---

## 3. Platform: PWA

Unchanged from Pantry Chef §3: home-screen install from Safari, `display: standalone`, service worker for offline, IndexedDB storage, `navigator.storage.persist()` plus export/import against iOS storage eviction, Chromium + Playwright WebKit for development on Linux, real-phone checks over an HTTPS preview URL. Hosted on **GitHub Pages** at `https://benstev1.github.io/jonas-bday/` (Vite `base: '/jonas-bday/'`, deployed by `.github/workflows/pages.yml`).

Simpler than Pantry Chef: no camera, no Tesseract WASM, no canvas limits, no Worker. The only network use is the first load and update checks.

---

## 4. Architecture

```mermaid
flowchart LR
  subgraph Phone["Phone (PWA)"]
    UI[UI: React + Vite]
    SW[Service worker<br/>app shell + drinks.json precached]
    DB[(IndexedDB<br/>bar, history, favorites, settings)]
    DR[(drinks.json<br/>read-only, versioned)]
    MATCH[Matcher<br/>main thread]
  end
  PAGES[GitHub Pages<br/>static assets]

  UI <--> DB
  UI --> MATCH --> DR
  PAGES --> SW --> UI
```

### 4.1 Stack
Pantry Chef's stack as built: TypeScript, Vite 6, React 19, `vite-plugin-pwa`, Dexie, Vitest 3, Playwright (WebKit), with the data pipeline in TypeScript under `tools/` run by `tsx`. Vite 6 and Vitest 3 stay pinned for the local Node 20.12. **Dropped:** `tesseract.js`, `@anthropic-ai/sdk`, the `worker/` package.

### 4.2 Repo layout
```
jonas-bday/
  app/                  # PWA source
    src/domain/         # pure logic: taxonomy, matcher, filters, units, strength (no browser APIs)
    src/db/
    src/ui/
    public/data/        # generated drinks.json (not committed)
  tools/                # taxonomy compiler, drink builder, classifiers, icons
  data/
    taxonomy/           # ingredients.txt, substitutions.txt, ids.lock.json, iba.txt
    fixtures/bars/      # golden bars + mini drink set for matcher tests
    raw/                # downloaded datasets (gitignored)
    reports/            # pipeline coverage and mapping audits
  DESIGN.md
```

### 4.3 Reuse from Pantry Chef
Pantry Chef isn't a git repository, so files are copied in rather than forked. It is about 4,000 lines across domain, UI, db, tools and worker.

| Pantry Chef file | Here | Change |
|------------------|------|--------|
| `domain/text.ts` | Kept | Add bar descriptors to strip ("freshly squeezed", "chilled", "e.g. …" brand hints) |
| `domain/taxonomy.ts`, `tools/build-taxonomy.ts` | Adapted | New fields `yields`, `abv`, `base`, `bottle`, `perishable`, `brand`; second rule arrow for "make" (§5.2) |
| `domain/match.ts` | Adapted | Already handles any-of slots, multi-ingredient substitutions, the coverage floor, and naming the item you own. Add `yields`, make rules, bottle-weighted ranking |
| `domain/filters.ts` | Rewritten | Cocktail filters (§6.5) |
| `domain/recipes.ts` | Replaced by `drinks.ts` | New record, one file instead of shards |
| `db/db.ts` | Adapted | Drop receipts and learned mappings; cook log becomes made log; add favorites |
| `ui/PantryTab`, `IngredientPicker`, `CookTab`, `FilterSheet`, `RecipeView`, `HistoryTab`, `SettingsTab`, `Onboarding`, `components`, `styles.css` | Adapted and renamed | Bar, Drinks, Drink view, etc. |
| `tools/build-recipes.ts`, `tools/classify.ts` | Rewritten | New source. The report structure ("only thing blocking a recipe") is reused |
| `tools/make-icons.ts`, PWA config in `vite.config.ts` | Kept | New name and icon |
| `domain/receipt.ts`, `domain/llm.ts`, `ui/ScanTab.tsx`, `ui/ocr.ts`, `worker/`, `abbreviations.txt`, `non-ingredients.txt` | **Dropped** | |

---

## 5. Domain model

### 5.1 Ingredient taxonomy (the core asset)
Same hand-edited line format as Pantry Chef (`data/taxonomy/ingredients.txt`, compiled to JSON, IDs pinned in `ids.lock.json`), new content and a few new fields. Expect 600–900 entries. Sections, which are also the Bar screen's groups:

Spirits · Liqueurs · Vermouth, wine & aperitifs · Beer & cider · Bitters · Syrups & sweeteners · Juices · Fresh (citrus, herbs, fruit) · Mixers · Dairy & eggs · Garnish & spice · Staples

```ts
interface Ingredient {
  id: number;              // stable integer, never reused
  name: string;            // "london dry gin"
  parent?: number;         // london dry gin → gin
  aliases: string[];       // "tanqueray", "beefeater", "gordon's"
  yields?: number[];       // lime → lime juice, lime wedge, lime wheel, lime peel   (new)
  category: Category;
  base?: BaseSpirit;       // gin | whiskey | rum | agave | vodka | brandy | other   (new; replaces isProtein)
  abv?: number;            // typical ABV, for strength estimates                    (new)
  bottle?: boolean;        // buying it means buying a bottle                         (new)
  perishable?: boolean;    // citrus, herbs, juice, dairy, eggs                       (new)
  brand?: boolean;         // a unique product shown by name: Campari, Chartreuse     (new)
  isStaple?: boolean;      // ice, water
  dietFlags: number;       // alcohol, egg, dairy, nuts, honey, gluten (beer)
}
```

**Hierarchy is directional** (kept). Owning a child satisfies a drink that asks for the parent, never the reverse.
- Own `bourbon` → satisfies "bourbon" and "whiskey".
- Own generic `rum` → does **not** satisfy "Jamaican rum" (a swap rule may offer it, §5.2).
- A parent link is added only when the child can *always* stand in. Flavored vodka is not a child of vodka, and aged rum is not a child of white rum. Those are swaps.

**Brands** come in two kinds:

| Kind | Examples | Modeled as |
|------|----------|-----------|
| A brand of a generic style | Tanqueray, Bacardi Carta Blanca, Carpano Antica, Angostura | Alias of the generic (London dry gin, white rum, sweet vermouth, aromatic bitters) |
| A unique product | Campari, Aperol, Green Chartreuse, Bénédictine, Cointreau, St-Germain, Lillet Blanc | Its own node with `brand`, optionally under a family parent (Cointreau < triple sec < orange liqueur), with swaps to its siblings |

Searching "Tanqueray" adds London dry gin, and the bar shows it as "Tanqueray" (`BarItem.label`, §5.4).

**Yields** (new). Owning a whole fruit or herb satisfies its preparations: `lime` yields lime juice, wedge, wheel, peel and zest; `egg` yields egg white and egg yolk; `mint` yields mint leaves and mint sprig. Yields are expanded together with ancestors, so they count as owned rather than as near misses. Bottled lime juice is a separate ingredient that reaches "lime juice" only through a swap (`ok`, "flatter, fine in a pinch").

### 5.2 Swaps and "make it" rules
Same file and format as Pantry Chef (`substitutions.txt`: `missing <- use [+ use2] | quality | note`), plus a second arrow for things you prepare:

```
# swap: use this instead
rye whiskey        <- bourbon             | good | Rounder and a little sweeter
cointreau          <- triple sec          | good
mezcal             <- tequila blanco      | ok   | Loses the smoke
peychaud's bitters <- angostura bitters   | ok   | Spicier, less anise
egg white          <- aquafaba            | good | 3/4 oz per egg white; vegan
club soda          <- sparkling water     | good
champagne          <- prosecco            | good
absinthe           <- pastis              | ok   | Sweeter; fine for a rinse

# make: prepare from what you own
simple syrup       <= sugar + water                | good | Equal parts by volume, stir until dissolved
rich simple syrup  <= sugar + water                | good | 2 parts sugar to 1 part water
honey syrup        <= honey + water                | good | 3 parts honey to 1 part warm water
grenadine          <= pomegranate juice + sugar    | good | Equal parts, warm until dissolved
ginger syrup       <= fresh ginger + sugar + water | good | Simmer sliced ginger in simple syrup, strain
```

Rules are one-directional and **not chained** at match time, so each is written in terms of things people actually keep (`sour mix <= lemon + lime + sugar + water`, not `<= simple syrup`). Start with ~250–350 hand-curated rules, prioritized by the pipeline's "blocks the most drinks" report.

### 5.3 Drink data (built offline, shipped read-only)
A few thousand drinks fit in one file (estimated 1–2 MB gzipped, measured in M0). Pantry Chef's index/detail shard split is dropped: `drinks.json` is precached, so the app works fully offline from first load.

```ts
interface Drink {
  id: number;                 // hash of normalized title + source, stable across rebuilds
  title: string;
  required: number[][];       // slots; each slot is any-of ("gin or vodka")
  optional: number[];         // garnish, "optional", "to taste"
  lines: {                    // for display, in source order
    amount?: number; unit?: Unit; text: string;
    ingredientId?: number; slot?: number; optional?: boolean;
  }[];
  garnish?: string;
  glass?: string;
  method: Method[];           // shake | stir | build | blend | muddle | layer | top
  steps: string[];
  base?: BaseSpirit;          // spirit with the largest volume
  style: Style[];             // §8.3
  abvEst: number;             // after dilution, estimated
  stdDrinks: number;          // estimated
  effort: 1 | 2 | 3;
  dietMask: number;
  rank: number;               // notability, §8.4
  family?: number;            // groups variations of one drink
}

type Unit = 'cl' | 'ml' | 'oz' | 'dash' | 'drop' | 'barspoon' | 'splash' | 'top' | 'rinse' | 'pinch' | 'whole';
```

### 5.4 User data (IndexedDB)
```ts
BarItem      { id, ingredientId, label?, addedAt, source: 'checklist' | 'search' | 'paste' }
MadeLog      { id, drinkId, madeAt, ranOutIds[] }
Favorite     { drinkId, addedAt }
RecentlyOut  { ingredientId, at }
Settings     { staples: number[], nearMissMax: 1|2|3, makeCountsAsReady: boolean,
               units: 'oz' | 'ml', hasBlender: boolean, lastBackupAt, dataVersion }
```
`label` keeps the name you picked ("Tanqueray") while matching uses the ingredient it maps to. Dropped from Pantry Chef: `Receipt`, `LearnedMap`, `llmEnabled`.

---

## 6. Feature design

### 6.1 Stocking the bar
Three ways in. All three resolve to taxonomy IDs through the same alias index as Pantry Chef's manual add.

1. **Checklist** (onboarding, and *Add* on the Bar tab): the ~120 ingredients used by the most drinks, grouped by section, as tap-to-toggle chips. A typical home bar is 15–40 items, and this covers most of them in a minute without typing.
2. **Search**: search-as-you-type over names, aliases and brands, with multi-add mode (kept). Unknown text → "Add as custom ingredient". It's kept and flagged, but never matches a drink (kept).
3. **Paste a list**: paste "tanqueray, campari, carpano antica, limes, angostura" from Notes or a message. Each item is resolved and shown in a review list (✓ matched, ? pick one, ✗ not found) before anything is added. This reuses the *review screen pattern* from Pantry Chef's receipt import, without OCR or the LLM.

**Staples**: ice (all styles) and water, assumed owned and never listed. Onboarding suggests sugar, since several make rules need it.

### 6.2 Matching engine
Pantry Chef's matcher, extended:

```
owned    = bar ∪ staples
expanded = owned ∪ ancestors(owned) ∪ yields(owned)               // §5.1
for each drink d:
    unmet = slots of d.required with no id in expanded             // slots are any-of
    for each unmet slot: try a make rule, then a swap rule,
                         whose ingredients are all in expanded
    nothing unmet                                  → Ready
    only make rules, and makeCountsAsReady         → Ready, tagged "prep"
    else, needs ≤ nearMissMax and coverage ≥ 50%   → Almost there
```

Runs on the main thread. Pantry Chef matched 50k recipes in well under half a second, and this is ~7k drinks. Re-run on any bar or settings change.

**Ready** is ordered by notability (§8.4), then by how many of your own items the drink uses.

### 6.3 Near misses ("Almost there")
Shown via a toggle on the Drinks tab, never mixed into Ready (kept). Every unmet slot resolves to exactly one of:

| Label | Meaning | Card text |
|-------|---------|-----------|
| **Make** | A make rule you can satisfy, in a drink that also needs a swap or a Need (or any drink, when "count homemade as ready" is off) | "Make simple syrup: sugar + water" |
| **Swap** | A swap rule you can satisfy | "Use bourbon instead of rye (good)" |
| **Need** | Nothing you own covers it | "Need: Campari" |

- **Limits**: at most `nearMissMax` Needs (default 2, setting 1–3), at most 3 swaps, and your bar must cover at least half of the drink's non-staple ingredients. The coverage floor is kept from Pantry Chef, so drinks you'd be making from scratch don't appear.
- **Ranking**: fewest *bottles* needed → fewest Needs → fewest `ok` swaps → fewest `good` swaps → notability. A missing lime ranks above a missing bottle of mezcal.
- **Needs are per drink only.** No "add to list" button, and Needs are never collected anywhere (§1.3).
- Swap and make notes appear on the card, and again inline on the drink page.

### 6.4 Edge cases
These decide whether the results feel right. Each one gets a golden-fixture test (§10).

| # | Case | Handling | Example |
|---|------|----------|---------|
| 1 | Drink names a brand, you own the generic | Swap within the family | "Cointreau" ← triple sec (good) |
| 2 | Drink names the generic, you own a brand | Brand is a child or alias | Own Cointreau → "triple sec" and "orange liqueur" are satisfied |
| 3 | Drink is more specific than your bottle | Child satisfies parent only; specific asks need a swap | Own bourbon: "whiskey" is Ready, "rye" is a swap |
| 4 | Related styles that aren't interchangeable | No parent link; `ok` swap with a note, or no rule at all | White, aged and Jamaican rum swap `ok`; dry and sweet vermouth never swap |
| 5 | Whole fruit vs juice, peel, wedge | `yields` | Own lemons → lemon juice and lemon twist are owned |
| 6 | Homemade syrups | Make rules; Ready with a "prep" tag by default | Simple syrup, honey syrup, grenadine |
| 7 | "Gin or vodka" | Any-of slot; either counts | |
| 8 | Garnish | Optional: shown ✓/✗ on the page, never blocks | Lime wheel, cherry, salt rim |
| 9 | Rinses and washes | Required, with generous swaps since the amount is tiny | Absinthe rinse ← pastis (ok) |
| 10 | "Top up with" | Required; unit `top` | Soda, ginger beer, champagne |
| 11 | Interchangeable mixers | Common parent or `good` swaps | Club soda, soda water, seltzer, sparkling water |
| 12 | Egg white, cream, honey | Diet flags; aquafaba swap for egg white | The vegan filter shows a Whiskey Sour with the swap |
| 13 | Ice styles | Cubed, crushed and block ice are all staples | |
| 14 | House-made or infused ingredients | A make rule if simple, otherwise the drink is dropped at build | Cinnamon syrup stays; "fat-washed bourbon" drinks are dropped |
| 15 | Ingredient that maps to nothing | Drink is dropped at build (Pantry Chef rule: every required ingredient must map), so Ready is always truthful | |
| 16 | Many versions of one drink | Grouped into a family; the best-ranked one shows, others under "Variations" | Daiquiri, Frozen Daiquiri, Daiquiri No.2 |
| 17 | Custom ingredient you own | Kept and flagged, never matches | A homemade liqueur |
| 18 | Blended drinks without a blender | Hidden when Settings says no blender | Frozen Margarita |

### 6.5 Filters and sorting
All applied on the in-memory drink list, instantly. This replaces Pantry Chef's cuisine, macro and protein filters.

| Filter | Source |
|--------|--------|
| Base spirit (multi): gin, whiskey, rum, agave, vodka, brandy, other, none | `base` |
| Strength: zero-proof, light, medium, strong | `stdDrinks` buckets, labelled "est." |
| Style: sour, highball, spirit-forward, fizz & collins, sparkling, tiki, creamy, bitter, hot | `style` (§8.3) |
| Method: shaken, stirred, built, blended | `method` |
| Ingredients: ≤ 3, ≤ 5, any | Number of required slots |
| Effort: easy, medium, involved | `effort` |
| Diet: no egg, no dairy, nut-free, vegan | `dietMask` |
| Glass | `glass` |
| Favorites only | User data |

**Sort**: best match (default), fewest ingredients, strength (either direction), A–Z, recently made last. Filters persist between sessions (kept).

### 6.6 Drink view
- Title, glass, method, strength (est.), style tags, effort, source attribution.
- Ingredients with amounts in **oz or ml** (setting). The source is in cl, displayed as bar-friendly fractions (¼, ½, ¾ oz, with 1 oz ≈ 30 ml as bartenders round). Each line is marked **✓ have**, **⚗ make**, **⇄ swap** or **✗ need**, with its note.
- A make line shows its mini-recipe inline ("Simple syrup: equal parts sugar and hot water, stir to dissolve").
- Garnish line, never blocking.
- Method steps, split from the source's method text.
- Scale for 1–8 drinks (Pantry Chef's servings scaler, kept). Pantry Chef's cook mode is dropped, since methods are one to three sentences.
- Variations in the same family, and a favorite star.
- Primary action at the bottom: **I made this**.

### 6.7 "I made this" flow
Kept from Pantry Chef, lighter:
```
Tap "I made this"
  → logged to History
  → Sheet: "Run out of anything?"
      bar items this drink used (including swap and make inputs),
      perishables first, nothing pre-checked
      + "Ran out of something else?" search
  → Confirm: checked items leave the bar and go to "Recently out" (one tap to re-add)
     Close without checking: just logged
```
Pantry Chef demoted recently cooked recipes. Drinks get repeated on purpose, so that's only a sort option here, not the default.

### 6.8 Screens
Bottom tabs: **Bar · Drinks · History · Settings** (Pantry Chef's Scan tab is gone).

- **Bar**: grouped by section, header "You can make N drinks", add (checklist, search, paste), swipe to remove, recently out.
- **Drinks**: Ready list with prep tags, "Almost there" toggle, filter sheet, sort menu.
- **History**: Made (count, last made, make again) and Favorites.
- **Settings**: staples, near-miss limit, count homemade as ready, units, blender, export/import, data version, storage status.
- **Onboarding** (first run): Add to Home Screen instructions, the checklist, done.

---

## 7. Mobile/PWA UX requirements
Unchanged from Pantry Chef §7: standalone display, safe-area padding, 44 px tap targets, bottom-reachable primary actions, native-feeling sheets, dark mode via `prefers-color-scheme`. Works fully offline after the first load, with no exceptions now.

---

## 8. Drink data pipeline (offline, `tools/`)

### 8.1 Sources
Checked 2026-12-18:

| Source | Size | Strengths | Weaknesses |
|--------|------|-----------|-----------|
| **[erwanlc/cocktails_recipe](https://huggingface.co/datasets/erwanlc/cocktails_recipe)** (Hugging Face, scraped from Difford's Guide) | 6,956 drinks | Quantities in cl, glass, garnish, method text with uppercase verbs (SHAKE, STIR, TOP) that are easy to parse | Brand-heavy names ("Bacardi Carta Blanca light rum"); licence "other" (scraped content) |
| **[erwanlc/cocktails_recipe_no_brand](https://huggingface.co/datasets/erwanlc/cocktails_recipe_no_brand)** | Same 6,956 | Adds `raw_ingredients` with brands removed ("white rum") | Lossy: "Pear & cognac liqueur" became "cognac". A hint, not the truth |
| [brianarbuckle/cocktail_recipes](https://huggingface.co/datasets/brianarbuckle/cocktail_recipes) | 875 | US oz, directions | Small, licence unknown |
| [TheCocktailDB](https://thecocktaildb.com/) | Several hundred (counts vary by source) | Categories, IBA tag, photos; free test key for development and non-commercial use | Small; production use needs a paid key |
| IBA official cocktails | ~100 names | Defines "the classics" | Names only, typed in by hand |

**Leading plan**: erwanlc/cocktails_recipe (both variants, joined by row) as the drinks, plus the IBA list as the classics signal. Other sources are used only as name lists for notability (§8.4), not as more recipes, which avoids cross-source deduplication in v1. As with Pantry Chef, the data is personal-use only: keep the URL unlisted and attribute the source. If the app is ever shared more widely, the data source must be revisited.

*Spike exit criteria*: ≥ 4,000 drinks keep every required ingredient mapped; on a random 200 drinks, ≥ 95% of ingredient lines map to the right ID (checked by hand); `drinks.json` ≤ 2 MB gzipped.

### 8.2 Pipeline stages
1. **Ingest** both variants, row-aligned.
2. **Parse amounts**: "6 cl", "0.75 cl", "2 dash", "1 barspoon", "Top up with", "1 fresh egg white", "6 mint leaves" → `{amount, unit}`.
3. **Resolve names** with the app's own resolver (Pantry Chef lesson: the pipeline and the app can't disagree). Try the branded string first against brand aliases, then fall back to the no-brand name. Log every disagreement to `data/reports/mapping-audit.txt`.
4. **Structure**: garnish → optional; method verbs → `method[]`; method text → `steps[]`.
5. **Quality filter**: every required ingredient maps; at least 2 ingredients; exact duplicates dropped.
6. **Families**: group variations by normalized title root plus ingredient overlap.
7. **Classify**: base spirit, style, effort, strength, diet mask, notability (§8.3, §8.4).
8. **Emit** `drinks.json` and a report: coverage, and the "only thing blocking a drink" ingredient list, which drove taxonomy work in Pantry Chef.

*Optional, dev-time only*: a one-off LLM pass may suggest aliases for the unmapped long tail. Its output is reviewed by hand and committed. The app never calls a model.

### 8.3 Classification
- **Base spirit**: the `base`-flagged ingredient with the largest volume.
- **Style** (multiple allowed), from ingredient roles and method: *sour* (spirit + citrus + sweetener, shaken), *highball* (built, spirit + carbonated mixer), *fizz & collins* (sour + soda), *sparkling* (topped with sparkling wine), *tiki* (rum + two or more juices, or orgeat/falernum), *creamy* (cream, yolk or cream liqueur), *bitter* (amaro or bitter aperitivo), *spirit-forward* (stirred, no juice), *hot*.
- **Strength**: ABV × volume per ingredient, plus a dilution factor by method, calibrated in M0 against a handful of published ABVs. Output as standard drinks and estimated ABV, shown only as buckets and labelled "est.".
- **Effort**: ingredient count, make components, egg (dry shake), muddling, layering, blending. Bucketed 1–3 at the 40th and 80th percentiles, as Pantry Chef did.
- **Diet mask**: OR of ingredient `dietFlags`.

### 8.4 Notability
With thousands of drinks, most are obscure riffs. Without a ranking signal, "Ready now" would lead with an Asian Pear Cocktail rather than a Daiquiri. A build-time score orders "best match":
- On the IBA official list: strong boost.
- Named in a second source (TheCocktailDB, brianarbuckle): boost.
- Large family (many variations usually means a well-known base drink): boost.
- Very long ingredient lists, or a shot glass: small demotion.
- `data/taxonomy/rank-overrides.txt` for a few hand-picked favorites.

### 8.5 Versioning
`dataVersion` in the file header (kept). Taxonomy IDs are stable and never reused, and drink IDs are hashes of normalized title + source, so the bar, favorites and history survive data rebuilds.

---

## 9. Storage, backup, privacy
Pantry Chef §9 without the LLM: all user data in IndexedDB, persistent storage requested on first run, one-file JSON export/import via the share sheet with a backup nudge. **Nothing leaves the device.**

---

## 10. Testing
- **Unit (Vitest)**: taxonomy compiler (yields, brands, make arrows, conflicts), amount parsing, unit display and fraction rounding, the resolver on branded strings, matcher (any-of, yields, make, swap, need, bottle ranking, coverage floor), filters, classifiers.
- **Golden fixtures** (`data/fixtures/bars/`): a few fixed bars ("bourbon, lemons and sugar", "gin and tonic house", "well stocked") against a mini drink set, with the expected Ready, prep and Almost there results and their exact labels. At least one fixture per §6.4 edge case.
- **Pipeline checks**: schema, ID integrity, ≥ 4,000 drinks, size budget.
- **E2E (Playwright, WebKit, mobile viewport)**: onboarding checklist → drinks appear; paste a list → review → add; near-miss toggle; units toggle; I made this → ran out → bar updated; offline reload.
- **Sanity read**: the top 25 Ready drinks for each golden bar should be drinks a bartender recognizes.
- **Device checklist** each milestone: install from Safari, offline mode, export to Files.

---

## 11. Milestones
Shorter than Pantry Chef's: no receipt, OCR or LLM work, and most of the app shell already exists.

| M | Scope | Exit criteria |
|---|-------|---------------|
| **M0: Fork + data spike** | Copy Pantry Chef in, strip receipts/OCR/LLM/worker, rename. Download the dataset. Seed the taxonomy with the ~300 most frequent ingredients and brands. First mapping report. | §8.1 spike criteria met; `npm test` green |
| **M1: Installable shell** | Bar tab with checklist and search, Dexie schema, deployed to GitHub Pages, installed on a phone | Launches from the home screen and works offline on the real phone |
| **M2: Drinks** | Pipeline v1, `drinks.json`, matcher with yields, Ready list, drink view with units. Edge-case fixtures written alongside the matcher. | "What can I make?" is sensible for a real bar |
| **M3: Near misses** | Make and swap rules (~300), Need limit, bottle-weighted ranking, Almost there toggle | Every §6.4 case passes; near misses are explainable |
| **M4: Filters + loop** | Filters and sort, notability, I made this, history, favorites | Full loop works end to end |
| **M5: Polish** | Paste a list, export/import, onboarding, empty states, performance pass, device checklist | Used for real for a week without data loss |

M3 is where this app earns its keep, since near misses and edge cases are the core requirement. That's why their fixtures land in M2, before the rules file grows.

---

## 12. Risks

| Risk | Likelihood | Mitigation |
|------|-----------|------------|
| Taxonomy and brand curation is large manual work | Certain | Frequency report, the no-brand column as a hint, start with the top ~300 |
| Licence of scraped Difford's data | Medium | Personal use, unlisted URL, attribution; swap the source if shared |
| Obscure drinks crowd out classics | High without mitigation | Notability (§8.4) and families |
| Swap quality is a matter of taste | Medium | `good`/`ok` plus notes, conservative rules, plain-text file that's easy to edit |
| Strength estimates are off | Medium | Buckets only, labelled "est." |
| The no-brand hint maps wrongly | Medium | Branded string first; audit report |
| iOS evicts PWA storage | Low–Medium | `persist()`, export/import, backup nudges |
| `drinks.json` too big | Low | Measured in the spike; size budget in CI |

---

## 13. Open items (decide later, not blocking)
1. ~~Who installs it, and by when.~~ Settled: a gift for Jonas, delivered 2026-12-18. Onboarding stands on its own (checklist, install hint, birthday note in `Onboarding.tsx` `GIFT_NOTE`).
2. Drink photos. TheCocktailDB has them for its drinks; licensing and size are unchecked.
3. "Which bottle would unlock the most drinks?" Deliberately left out because it leans toward shopping. Easy to add later if wanted.
4. Zero-proof spirits as their own base category, or grouped under "other".

---

## 14. Cross-reference with Pantry Chef

| Pantry Chef | Here | Notes |
|-------------|------|-------|
| §1.2 Core loop | Adapted | Scan step removed |
| §1.3 Non-goals | Adapted | Shopping list moved from "v2" to "never"; receipts are now a non-goal |
| §1.4 Principles | 1 changed, 2–3 kept, 4 replaced | No AI at runtime; "correctable" becomes "explains itself" |
| D1 PWA | Kept | |
| D2 Bundled dataset | Kept, new source | Difford's-derived set on Hugging Face |
| D3 Small LLM for receipts | Dropped | |
| D4 Local-only | Kept | |
| §3 Platform | Kept, minus camera and OCR | |
| §4 Architecture | Simplified | No Worker, OCR or shards |
| §5.1 Taxonomy | Kept format, new fields | `yields`, `abv`, `base`, `bottle`, `perishable`, `brand` |
| §5.1 Substitutions | Kept format, plus make rules | `<=` arrow; make results can count as Ready |
| §5.2 Recipe index and shards | Replaced | One `drinks.json` |
| §5.3 User data | Adapted | Receipt and LearnedMap dropped; Favorite and `label` added |
| §6.1 Manual add | Kept, extended | Plus checklist and paste a list |
| §6.2–6.5 Receipt import, filtering, resolution, LLM | Dropped | Review-screen pattern reused for paste |
| §6.6 Matching | Kept, extended | Yields, make rules, bottle-weighted ranking |
| §6.7 Filters | Replaced | Cuisine, macros, protein → base spirit, strength, style, method |
| §6.8 Recipe view | Adapted | Cook mode dropped; units toggle added |
| §6.9 I made this | Kept | No recency demotion by default |
| §6.10 Screens | Adapted | Scan tab removed |
| §8 Pipeline | Rewritten | New source; TypeScript and shared resolver kept |
| §10 Testing | Adapted | Receipt fixtures → golden bars |
| §13.5 Shopping list (v2 idea) | Removed for good | |
| §14 As-built lessons | Adopted as starting choices | TypeScript pipeline, line-format taxonomy with ID lock, main-thread matching, every-ingredient-maps rule, swaps name the item you own, Node 20.12 pins |

## 15. As built (v1, 2026-12-18)

Built in one afternoon for delivery the same night, so scope was cut to what makes the core loop work.

**In:** onboarding checklist; My Bar (quick-add checklist by section, search with brand aliases, "Out" button, recently ran out, free-text items); Drinks (Ready now / Almost there, name search, quick base chips, filters for base, style, strength, method, ingredient count, effort, diet and favorites; sorts); drink page (have / make / swap / need / optional marks with notes, oz/ml toggle, ×1–12 scaling, garnish, method steps, other versions, favorite, "I made this" with a ran-out sheet); Saved (favorites, made log); Settings (near-miss limit, homemade-as-ready, blender, units, export/import, storage). Matcher tests on the real data in `app/src/domain/match.test.ts`.

**Matcher as built:** `make` rules (simple syrup from sugar + water, and so on) count as Ready with a "Prep" tag when `makeCountsAsReady` is on. Near misses allow up to `nearMissMax` Need items and 3 swaps, require ≥50% coverage when anything is needed, and sort by bottles needed, then items needed, then ok-quality swaps, then swap count, then rank.

**Labels:** strength buckets are Zero-proof / Light / Standard / Strong; effort is Easy / Moderate / Involved.

**Deferred:** paste-a-list input, "unlocks the most drinks" suggestions, the cocktail-name-to-ingredients helper, WebKit test runs, a data-refresh path that doesn't need a rebuild.

**Licence note:** the recipe data (Difford's Guide via the Hugging Face `erwanlc/cocktails_recipe` dataset) is for personal use. GitHub Pages on a free plan needs a public repo, which makes `drinks.json` publicly fetchable. That's acceptable for a private gift, but it shouldn't be promoted or published as a product.
