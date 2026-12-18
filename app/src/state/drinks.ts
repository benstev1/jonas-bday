/** Loads the bundled drink list once. */
import { decodeDrink, type Drink, type DrinkFile } from '../domain/drinks';

export interface DrinkStore {
  version: string;
  drinks: Drink[];
  byId: Map<number, Drink>;
}

const base = import.meta.env.BASE_URL;
let storePromise: Promise<DrinkStore> | undefined;

export function loadDrinks(): Promise<DrinkStore> {
  storePromise ??= fetch(`${base}data/drinks.json`)
    .then((res) => {
      if (!res.ok) throw new Error(`Drink data is missing (${res.status}). Run "npm run data" to build it.`);
      return res.json() as Promise<DrinkFile>;
    })
    .then((file) => {
      const drinks = file.drinks.map(decodeDrink);
      return { version: file.version, drinks, byId: new Map(drinks.map((d) => [d.id, d])) };
    })
    .catch((err) => {
      storePromise = undefined;
      throw err;
    });
  return storePromise;
}
