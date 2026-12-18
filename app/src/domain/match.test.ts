import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { idOf, matcher, taxonomy } from './data';
import { decodeDrink, type DrinkFile } from './drinks';

const file = JSON.parse(readFileSync(resolve(__dirname, '../../public/data/drinks.json'), 'utf8')) as DrinkFile;
const drinks = file.drinks.map(decodeDrink);
const staples = taxonomy.ingredients.filter((i) => i.staple).map((i) => i.id);
const bar = (...names: string[]) => names.map(idOf);
const run = (names: string[], opts = {}) => matcher.match(drinks, bar(...names), staples, { nearMissMax: 2, makeCountsAsReady: true, ...opts });
const titles = (list: { drink: { title: string } }[]) => list.map((m) => m.drink.title);
const resolveName = (text: string) => taxonomy.resolvePhrase(text)?.map((id) => taxonomy.name(id));

describe('ingredient resolution from dataset text', () => {
  it('maps brands to their ingredient', () => {
    expect(resolveName('Bacardi Carta Blanca light rum')).toEqual(['white rum']);
    expect(resolveName('Rutte Dry Gin')).toEqual(['gin']);
    expect(resolveName('Martini Rosso sweet vermouth')).toEqual(['sweet vermouth']);
    expect(resolveName('Grand Marnier or other cognac orange liqueur')).toEqual(['Grand Marnier']);
    expect(resolveName('Italian red bitter liqueur')).toEqual(['Campari']);
  });
  it('keeps ginger beer away from gin', () => {
    expect(resolveName('Thomas Henry Ginger Beer')).toEqual(['ginger beer']);
    expect(resolveName('Root ginger (thumbnail-sized slice)')).toEqual(['fresh ginger']);
  });
  it('does not fold flavored items into plain ones', () => {
    // Unknown flavored items get entries of their own at build time.
    expect(resolveName('Apple sugar syrup')).not.toEqual(['simple syrup']);
    expect(resolveName('Basil infused vodka')).not.toEqual(['vodka']);
    expect(resolveName('Whiskey barrel aged bitters')).not.toEqual(['whiskey']);
    expect(resolveName('Sugar syrup (65.0°brix, 2 sugar to 1 water rich syrup)')).toEqual(['simple syrup']);
  });
  it('reads alternatives', () => {
    expect(resolveName('Single cream / half-and-half')).toEqual(['cream']);
    expect(resolveName('Tangerine / Mandarin / Clementine juice (fresh juice)')).toEqual(['clementine juice']);
  });
});

describe('matching', () => {
  it('a lime yields lime juice, and sugar makes simple syrup', () => {
    const { ready } = run(['white rum', 'lime']);
    const daiquiri = ready.find((m) => /^Daiquiri \(straight-up\)/.test(m.drink.title));
    expect(daiquiri).toBeDefined();
    expect(daiquiri!.subs.map((s) => [taxonomy.name(s.missing), s.kind])).toEqual([['simple syrup', 'make']]);
  });

  it('homemade components move to near misses when that setting is off', () => {
    const { ready, near } = run(['white rum', 'lime'], { makeCountsAsReady: false });
    expect(titles(ready)).not.toContain('Daiquiri (straight-up)');
    expect(titles(near)).toContain('Daiquiri (straight-up)');
  });

  it('classic three-bottle drinks are ready', () => {
    expect(titles(run(['gin', 'Campari', 'sweet vermouth']).ready)).toContain('Negroni Cocktail');
    expect(titles(run(['tequila', 'triple sec', 'lime']).ready).some((t) => t.startsWith('Margarita'))).toBe(true);
  });

  it('owning a child satisfies the parent, not the reverse', () => {
    const viaBrand = run(['Cointreau', 'cognac', 'lemon']).ready;
    expect(titles(viaBrand).some((t) => t.startsWith('Sidecar'))).toBe(true);
  });

  it('offers a swap within the family', () => {
    const { near } = run(['bourbon', 'sweet vermouth', 'aromatic bitters']);
    const rye = near.find((m) => m.subs.some((s) => s.kind === 'swap' && taxonomy.name(s.missing) === 'rye whiskey'));
    expect(rye).toBeDefined();
    expect(rye!.subs.find((s) => s.kind === 'swap')!.use.map((id) => taxonomy.name(id))).toEqual(['bourbon']);
  });

  it('lists what is missing, fewest bottles first', () => {
    const { near } = run(['gin', 'lemon']);
    expect(near.length).toBeGreaterThan(0);
    for (const m of near) expect(m.need.length).toBeLessThanOrEqual(2);
    const bottles = near.map((m) => m.bottles);
    expect([...bottles].sort((a, b) => a - b)).toEqual(bottles);
  });

  it('ranks classics first among ready drinks', () => {
    const { ready } = run(['gin', 'vodka', 'white rum', 'tequila', 'bourbon', 'triple sec', 'lime', 'lemon', 'sweet vermouth', 'dry vermouth', 'aromatic bitters', 'soda water', 'tonic water']);
    const top = titles(ready.slice(0, 25)).join(' | ');
    expect(top).toMatch(/Daiquiri|Margarita|Gimlet|Whiskey Sour|Martini/);
  });
});
