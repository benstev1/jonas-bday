import type { Drink } from './drinks';
import type { Taxonomy } from './taxonomy';

export interface SubstitutionRule {
  for: number;
  use: number[];
  q: 'good' | 'ok';
  /** "make": prepare it from these (simple syrup from sugar). "swap": use these instead. */
  kind: 'make' | 'swap';
  note?: string;
}

export interface AppliedSub {
  /** What the drink asks for. */
  missing: number;
  /** What to use from the bar instead (the items actually owned). */
  use: number[];
  quality: 'good' | 'ok';
  kind: 'make' | 'swap';
  note?: string;
}

export interface MatchResult {
  drink: Drink;
  /** 'ready': makeable now (possibly after a quick prep). 'near': needs a swap or one or two things. */
  status: 'ready' | 'near';
  subs: AppliedSub[];
  /** Ingredients you don't have and can't stand in for (first choice of each unmet slot). */
  need: number[];
  /** How many of `need` are whole bottles. */
  bottles: number;
  /** Share of non-staple required ingredients already covered, 0..1. */
  coverage: number;
  /** How many owned, non-staple ingredients the drink uses. */
  used: number;
}

export interface MatchOptions {
  /** Most items a near-miss may need. */
  nearMissMax: number;
  /** Drinks that only need something made from what you own count as ready. */
  makeCountsAsReady: boolean;
  /** Most swaps a near-miss may rely on. */
  maxSwaps?: number;
}

const order = (r: SubstitutionRule) => (r.q === 'good' ? 0 : 2) + (r.kind === 'make' ? 0 : 1);

export class Matcher {
  private rules = new Map<number, SubstitutionRule[]>();
  private size: number;
  private tax: Taxonomy;

  constructor(tax: Taxonomy, rules: SubstitutionRule[]) {
    this.tax = tax;
    for (const r of rules) {
      const list = this.rules.get(r.for) ?? [];
      list.push(r);
      this.rules.set(r.for, list);
    }
    for (const list of this.rules.values()) list.sort((a, b) => order(a) - order(b) || a.use.length - b.use.length);
    this.size = Math.max(0, ...tax.ingredients.map((i) => i.id)) + 1;
  }

  /** Flags for every ingredient the bar can stand in for (owned + yields + ancestors). */
  private table(ids: Iterable<number>): Uint8Array {
    const t = new Uint8Array(this.size);
    for (const id of this.tax.expandOwned(ids)) if (id < this.size) t[id] = 1;
    return t;
  }

  /** The owned item that covers `id`: itself, a child of it, or something that yields it. */
  private ownedFor(id: number, onHand: number[]): number {
    if (onHand.includes(id)) return id;
    const viaChild = onHand.find((o) => this.tax.ancestors(o).includes(id));
    if (viaChild != null) return viaChild;
    const viaYield = onHand.find((o) => (this.tax.get(o)?.yields ?? []).some((y) => y === id || this.tax.ancestors(y).includes(id)));
    return viaYield ?? id;
  }

  private substitute(missing: number, have: Uint8Array, onHand: number[]): AppliedSub | undefined {
    const rule = this.rules.get(missing)?.find((r) => r.use.every((u) => have[u]));
    if (!rule) return undefined;
    return { missing, use: rule.use.map((u) => this.ownedFor(u, onHand)), quality: rule.q, kind: rule.kind, note: rule.note };
  }

  match(drinks: Drink[], owned: Iterable<number>, staples: Iterable<number>, opts: MatchOptions): { ready: MatchResult[]; near: MatchResult[] } {
    const ownedList = [...owned];
    const stapleList = [...staples];
    const onHand = [...ownedList, ...stapleList];
    const have = this.table(onHand);
    const stapleOnly = this.table(stapleList);
    const ownedOnly = this.table(ownedList);
    const maxSwaps = opts.maxSwaps ?? 3;
    const ready: MatchResult[] = [];
    const near: MatchResult[] = [];

    for (const drink of drinks) {
      let unmet: number[][] | undefined;
      let nonStaple = 0;
      let used = 0;
      for (const slot of drink.required) {
        let ok = false;
        let viaBar = false;
        let staple = false;
        for (const id of slot) {
          if (have[id]) ok = true;
          if (ownedOnly[id]) viaBar = true;
          if (stapleOnly[id]) staple = true;
        }
        if (!staple) nonStaple++;
        if (viaBar && !staple) used++;
        if (!ok) (unmet ??= []).push(slot);
      }
      if (!unmet) {
        ready.push({ drink, status: 'ready', subs: [], need: [], bottles: 0, coverage: 1, used });
        continue;
      }
      if (unmet.length > opts.nearMissMax + maxSwaps + 2) continue;

      const subs: AppliedSub[] = [];
      const need: number[] = [];
      for (const slot of unmet) {
        let applied: AppliedSub | undefined;
        for (const id of slot) {
          applied = this.substitute(id, have, onHand);
          if (applied) break;
        }
        if (applied) subs.push(applied);
        else need.push(slot[0]);
        if (need.length > opts.nearMissMax) break;
      }
      if (need.length > opts.nearMissMax) continue;
      const swaps = subs.filter((s) => s.kind === 'swap');
      if (swaps.length > maxSwaps) continue;
      const allMade = need.length === 0 && swaps.length === 0;
      if (allMade && opts.makeCountsAsReady) {
        ready.push({ drink, status: 'ready', subs, need, bottles: 0, coverage: 1, used });
        continue;
      }
      const coverage = nonStaple ? Math.max(0, nonStaple - need.length - swaps.length * 0.5) / nonStaple : 1;
      // Don't suggest drinks your bar contributes almost nothing to.
      if (need.length > 0 && coverage < 0.5) continue;
      const bottles = need.filter((id) => this.tax.get(id)?.bottle).length;
      near.push({ drink, status: 'near', subs, need, bottles, coverage, used });
    }

    const okSwaps = (m: MatchResult) => m.subs.filter((s) => s.kind === 'swap' && s.quality === 'ok').length;
    const swapCount = (m: MatchResult) => m.subs.filter((s) => s.kind === 'swap').length;
    near.sort((a, b) =>
      a.bottles - b.bottles || a.need.length - b.need.length || okSwaps(a) - okSwaps(b) ||
      swapCount(a) - swapCount(b) || b.drink.rank - a.drink.rank);
    ready.sort((a, b) => b.drink.rank - a.drink.rank || b.used - a.used);
    return { ready, near };
  }

  /** Per-ingredient status for the drink page. */
  explain(owned: Iterable<number>, staples: Iterable<number>) {
    const onHand = [...owned, ...staples];
    const have = this.table(onHand);
    return {
      has: (ids: number[]) => ids.some((id) => have[id]),
      /** The owned item that covers one of `ids`, for "✓ Tanqueray". */
      coveredBy: (ids: number[]) => {
        const id = ids.find((x) => have[x]);
        return id == null ? undefined : this.ownedFor(id, onHand);
      },
      substituteFor: (ids: number[]): AppliedSub | undefined => {
        for (const id of ids) {
          const applied = this.substitute(id, have, onHand);
          if (applied) return applied;
        }
        return undefined;
      },
    };
  }

  /**
   * Owned bar items (not staples) a drink draws on, including items used for
   * swaps and homemade components. This is the list offered by "Run out?".
   */
  barItemsUsed(drink: Drink, owned: Iterable<number>, staples: Iterable<number>): number[] {
    const ownedSet = new Set(owned);
    const stapleSet = new Set(staples);
    const onHand = [...ownedSet, ...stapleSet];
    const have = this.table(onHand);
    const out = new Set<number>();
    const addOwnedFor = (target: number) => {
      const o = this.ownedFor(target, onHand);
      if (ownedSet.has(o) && !stapleSet.has(o)) out.add(o);
    };
    for (const slot of [...drink.required, ...drink.optional.map((o) => [o])]) {
      const hit = slot.find((id) => have[id]);
      if (hit != null) { addOwnedFor(hit); continue; }
      for (const id of slot) {
        const rule = this.rules.get(id)?.find((r) => r.use.every((u) => have[u]));
        if (rule) { for (const u of rule.use) addOwnedFor(u); break; }
      }
    }
    return [...out];
  }
}
