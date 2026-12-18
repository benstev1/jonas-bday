import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useState } from 'react';
import { db, DEFAULT_SETTINGS, getSettings, type Settings } from '../db/db';
import { loadDrinks, type DrinkStore } from './drinks';

/** Settings, live. `undefined` until first read so screens don't flash defaults. */
export function useSettings(): Settings | undefined {
  return useLiveQuery(() => getSettings(), []);
}

export function useSettingsOrDefault(): Settings {
  return useSettings() ?? DEFAULT_SETTINGS;
}

export function useBar() {
  return useLiveQuery(() => db.bar.toArray(), []);
}

export function useFavorites(): Set<number> {
  const rows = useLiveQuery(() => db.favorites.toArray(), []);
  return useMemo(() => new Set((rows ?? []).map((r) => r.drinkId)), [rows]);
}

export function useDrinkStore(): { store?: DrinkStore; error?: string; retry: () => void } {
  const [store, setStore] = useState<DrinkStore>();
  const [error, setError] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    setError(undefined);
    loadDrinks().then(
      (s) => live && setStore(s),
      (e: Error) => live && setError(e.message),
    );
    return () => { live = false; };
  }, [attempt]);
  return { store, error, retry: () => setAttempt((n) => n + 1) };
}
