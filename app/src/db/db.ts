/**
 * All user data lives here, in IndexedDB on the phone. Nothing is synced.
 * The drink data and taxonomy are separate, read-only, and replaceable.
 */
import Dexie, { type Table } from 'dexie';
import { taxonomy } from '../domain/data';
import { EMPTY_FILTERS, type Filters, type SortKey } from '../domain/filters';
import type { Units } from '../ui/units';

export interface BarItem {
  ingredientId: number;
  addedAt: number;
  /** The name it was added by, e.g. "Tanqueray" for London dry gin. */
  label?: string;
}

/** Free-text items the taxonomy doesn't know. Kept for reference; never match drinks. */
export interface CustomItem {
  id?: number;
  name: string;
  addedAt: number;
}

export interface MadeEntry {
  id?: number;
  drinkId: number;
  title: string;
  madeAt: number;
  ranOutIds: number[];
}

export interface Favorite {
  drinkId: number;
  title: string;
  addedAt: number;
}

export interface RecentlyOut {
  ingredientId: number;
  removedAt: number;
}

export interface Settings {
  onboarded: boolean;
  staples: number[];
  nearMissMax: 1 | 2 | 3;
  makeCountsAsReady: boolean;
  units: Units;
  hasBlender: boolean;
  filters: Filters;
  sort: SortKey;
  lastBackupAt?: number;
}

export const DEFAULT_SETTINGS: Settings = {
  onboarded: false,
  staples: taxonomy.ingredients.filter((i) => i.staple).map((i) => i.id),
  nearMissMax: 2,
  makeCountsAsReady: true,
  units: 'oz',
  hasBlender: true,
  filters: EMPTY_FILTERS,
  sort: 'best',
};

class AppDB extends Dexie {
  bar!: Table<BarItem, number>;
  custom!: Table<CustomItem, number>;
  made!: Table<MadeEntry, number>;
  favorites!: Table<Favorite, number>;
  recentlyOut!: Table<RecentlyOut, number>;
  kv!: Table<{ key: string; value: unknown }, string>;

  constructor() {
    super('bar-cart');
    this.version(1).stores({
      bar: 'ingredientId, addedAt',
      custom: '++id',
      made: '++id, drinkId, madeAt',
      favorites: 'drinkId, addedAt',
      recentlyOut: 'ingredientId, removedAt',
      kv: 'key',
    });
  }
}

export const db = new AppDB();

// ---------------------------------------------------------------- settings
export async function getSettings(): Promise<Settings> {
  const row = await db.kv.get('settings');
  const saved = (row?.value ?? {}) as Partial<Settings>;
  return { ...DEFAULT_SETTINGS, ...saved, filters: { ...EMPTY_FILTERS, ...saved.filters } };
}

export async function saveSettings(patch: Partial<Settings>): Promise<void> {
  await db.transaction('rw', db.kv, async () => {
    const current = await getSettings();
    await db.kv.put({ key: 'settings', value: { ...current, ...patch } });
  });
}

// ---------------------------------------------------------------- bar
export async function addToBar(items: { id: number; label?: string }[]): Promise<number> {
  const now = Date.now();
  let added = 0;
  await db.transaction('rw', db.bar, db.recentlyOut, async () => {
    for (const { id, label } of items) {
      if (await db.bar.get(id)) continue;
      await db.bar.put({ ingredientId: id, addedAt: now, ...(label ? { label } : {}) });
      await db.recentlyOut.delete(id);
      added++;
    }
  });
  return added;
}

/** Remove items. With `ranOut`, they are remembered for one-tap re-adding. */
export async function removeFromBar(ids: number[], ranOut = true): Promise<void> {
  const now = Date.now();
  await db.transaction('rw', db.bar, db.recentlyOut, async () => {
    await db.bar.bulkDelete(ids);
    if (ranOut) await db.recentlyOut.bulkPut(ids.map((ingredientId) => ({ ingredientId, removedAt: now })));
    const stale = await db.recentlyOut.orderBy('removedAt').reverse().offset(30).primaryKeys();
    await db.recentlyOut.bulkDelete(stale);
  });
}

// ---------------------------------------------------------------- drinks
export async function logMade(entry: Omit<MadeEntry, 'id' | 'madeAt'>): Promise<void> {
  await db.made.add({ ...entry, madeAt: Date.now() });
  if (entry.ranOutIds.length) await removeFromBar(entry.ranOutIds, true);
}

export async function toggleFavorite(drinkId: number, title: string): Promise<boolean> {
  if (await db.favorites.get(drinkId)) { await db.favorites.delete(drinkId); return false; }
  await db.favorites.put({ drinkId, title, addedAt: Date.now() });
  return true;
}

// ---------------------------------------------------------------- backup
const TABLES = ['bar', 'custom', 'made', 'favorites', 'recentlyOut', 'kv'] as const;
const APP = 'bar-cart';

export interface Backup {
  app: typeof APP;
  version: 1;
  exportedAt: string;
  tables: Record<(typeof TABLES)[number], unknown[]>;
}

export async function exportAll(): Promise<Backup> {
  const tables = {} as Backup['tables'];
  for (const name of TABLES) tables[name] = await db.table(name).toArray();
  await saveSettings({ lastBackupAt: Date.now() });
  return { app: APP, version: 1, exportedAt: new Date().toISOString(), tables };
}

/** Replaces everything on the device with the backup's contents. */
export async function importAll(backup: Backup): Promise<void> {
  if (backup?.app !== APP || backup.version !== 1 || !backup.tables) throw new Error('This file is not a Bar Cart backup.');
  await db.transaction('rw', TABLES.map((t) => db.table(t)), async () => {
    for (const name of TABLES) {
      await db.table(name).clear();
      const rows = backup.tables[name];
      if (Array.isArray(rows) && rows.length) await db.table(name).bulkPut(rows);
    }
  });
}

export async function storageStatus(): Promise<{ persisted: boolean; usedMB?: number }> {
  const persisted = (await navigator.storage?.persisted?.()) ?? false;
  const estimate = await navigator.storage?.estimate?.();
  return { persisted, usedMB: estimate?.usage != null ? Math.round(estimate.usage / 1e5) / 10 : undefined };
}

export async function requestPersistence(): Promise<boolean> {
  return (await navigator.storage?.persist?.()) ?? false;
}
