import { useEffect, useMemo, useState } from 'react';
import { saveSettings, toggleFavorite } from '../db/db';
import { matcher, taxonomy } from '../domain/data';
import { BASE_LABELS, TYPE_LABELS, drinkType, splitTitle } from '../domain/drinks';
import { activeFilterCount, applyFilters, EMPTY_FILTERS, SORT_LABELS, sortResults, type Filters, type SortKey } from '../domain/filters';
import type { MatchResult } from '../domain/match';
import type { Base } from '../domain/taxonomy';
import { useBar, useDrinkStore, useFavorites, useSettings } from '../state/hooks';
import { capitalize } from '../domain/text';
import { Chip, Icon } from './components';
import { FilterSheet } from './FilterSheet';
import { TypeBadge } from './TypeIcon';

const PAGE = 40;
const QUICK_BASES: Base[] = ['gin', 'whiskey', 'rum', 'agave', 'vodka', 'brandy'];

const name = (id: number) => taxonomy.name(id);
const names = (ids: number[]) => ids.map(name).join(' + ');

/** The one line under a drink's name: its type when ready, otherwise what's missing. */
function summary(result: MatchResult): { text: string; tone?: 'need' | 'swap' | 'make' } {
  const d = result.drink;
  if (result.status === 'ready') return { text: `${TYPE_LABELS[drinkType(d.styles)]} · ${d.required.length} ingredients` };
  const swaps = result.subs.filter((s) => s.kind === 'swap');
  if (result.need.length) {
    const more = swaps.length ? ` · ${swaps.length} ${swaps.length === 1 ? 'swap' : 'swaps'}` : '';
    return { text: `Need ${result.need.map(name).join(' & ')}${more}`, tone: 'need' };
  }
  if (swaps.length) {
    const more = swaps.length > 1 ? ` +${swaps.length - 1}` : '';
    return { text: `${capitalize(names(swaps[0].use))} instead of ${name(swaps[0].missing)}${more}`, tone: 'swap' };
  }
  const makes = result.subs.filter((s) => s.kind === 'make');
  return { text: `Make ${makes.map((m) => name(m.missing)).join(' & ')} first`, tone: 'make' };
}

export function DrinkCard({ result, onOpen, favorite }: { result: MatchResult; onOpen: () => void; favorite: boolean }) {
  const d = result.drink;
  const [title, variant] = splitTitle(d.title);
  const line = summary(result);
  return (
    <div className="card drink-row">
      <button className="drink-open" onClick={onOpen}>
        <TypeBadge type={drinkType(d.styles)} />
        <div className="grow">
          <div className="drink-name">{title}{variant && <span className="variant"> {variant}</span>}</div>
          <div className={'drink-line' + (line.tone ? ` ${line.tone}` : '')}>{line.text}</div>
        </div>
      </button>
      <button
        className="icon-btn fav-btn" aria-pressed={favorite}
        aria-label={favorite ? `Remove ${title} from favorites` : `Add ${title} to favorites`}
        onClick={() => void toggleFavorite(d.id, d.title)}
      >
        <Icon name="star" />
      </button>
    </div>
  );
}

export function DrinksTab({ onOpen, onGoBar }: { onOpen: (drinkId: number) => void; onGoBar: () => void }) {
  const bar = useBar();
  const settings = useSettings();
  const favorites = useFavorites();
  const { store, error, retry } = useDrinkStore();
  const [mode, setMode] = useState<'ready' | 'near'>('ready');
  const [showFilters, setShowFilters] = useState(false);
  const [shown, setShown] = useState(PAGE);
  const [query, setQuery] = useState('');

  const matches = useMemo(() => {
    if (!store || !bar || !settings) return undefined;
    return matcher.match(store.drinks, bar.map((p) => p.ingredientId), settings.staples, {
      nearMissMax: settings.nearMissMax, makeCountsAsReady: settings.makeCountsAsReady,
    });
  }, [store, bar, settings?.staples, settings?.nearMissMax, settings?.makeCountsAsReady]); // eslint-disable-line react-hooks/exhaustive-deps

  const filters: Filters = useMemo(() => ({ ...(settings?.filters ?? EMPTY_FILTERS), query }), [settings?.filters, query]);
  const sort: SortKey = settings?.sort ?? 'best';
  const hasBlender = settings?.hasBlender ?? true;

  const lists = useMemo(() => {
    if (!matches) return undefined;
    const ctx = { favorites, hasBlender };
    return {
      ready: sortResults(applyFilters(matches.ready, filters, ctx), sort),
      near: sortResults(applyFilters(matches.near, filters, ctx), sort),
    };
  }, [matches, filters, sort, favorites, hasBlender]);

  useEffect(() => setShown(PAGE), [mode, filters, sort]);

  if (error) {
    return (
      <div className="screen">
        <div className="screen-head"><h1>Drinks</h1></div>
        <div className="banner error">{error}</div>
        <button className="btn block" style={{ marginTop: 12 }} onClick={retry}>Try again</button>
      </div>
    );
  }
  if (!lists || !matches || !settings || !store || !bar) {
    return <div className="screen"><div className="screen-head"><h1>Drinks</h1></div><div className="empty"><div className="spinner" /><p style={{ marginTop: 12 }}>Loading drinks…</p></div></div>;
  }

  const setFilters = (f: Filters) => { setQuery(f.query ?? ''); void saveSettings({ filters: { ...f, query: undefined } }); };
  const quickBase = (b: Base) => setFilters({ ...filters, bases: filters.bases.length === 1 && filters.bases[0] === b ? [] : [b] });
  const list = lists[mode];
  const nFilters = activeFilterCount(filters);

  return (
    <div className="screen">
      <div className="screen-head">
        <h1>Drinks</h1>
      </div>

      {bar.length === 0 ? (
        <div className="empty">
          <h2>Your bar is empty</h2>
          <p>Add what you have and the drinks you can make will show up here.</p>
          <button className="btn primary" onClick={onGoBar}>Stock the bar</button>
        </div>
      ) : (
        <>
          <div className="controls">
          <div className="segmented" role="group" aria-label="Which drinks to show">
            <button aria-pressed={mode === 'ready'} onClick={() => setMode('ready')}>Ready now<span className="count">{lists.ready.length.toLocaleString()}</span></button>
            <button aria-pressed={mode === 'near'} onClick={() => setMode('near')}>Almost there<span className="count">{lists.near.length.toLocaleString()}</span></button>
          </div>

          <div className="search">
            <Icon name="search" />
            <input className="field" type="search" placeholder="Search by name" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>

          <div className="chips scroll">
            <button className="chip" aria-pressed={nFilters > 0} onClick={() => setShowFilters(true)}><Icon name="filter" />Filters{nFilters ? ` · ${nFilters}` : ''}</button>
            <label className="chip" style={{ position: 'relative' }}>
              <Icon name="sort" />{SORT_LABELS[sort]}
              <select
                aria-label="Sort by" value={sort} onChange={(e) => void saveSettings({ sort: e.target.value as SortKey })}
                style={{ position: 'absolute', inset: 0, opacity: 0, width: '100%' }}
              >
                {(Object.keys(SORT_LABELS) as SortKey[]).map((k) => <option key={k} value={k}>{SORT_LABELS[k]}</option>)}
              </select>
            </label>
            {QUICK_BASES.map((b) => (
              <Chip key={b} on={filters.bases.length === 1 && filters.bases[0] === b} onClick={() => quickBase(b)}>{BASE_LABELS[b]}</Chip>
            ))}
          </div>
          </div>

          {list.length > 0 && (
            <div className="drink-cards">
              {list.slice(0, shown).map((m) => <DrinkCard key={m.drink.id} result={m} favorite={favorites.has(m.drink.id)} onOpen={() => onOpen(m.drink.id)} />)}
            </div>
          )}
          {list.length > shown && <button className="btn block" style={{ marginTop: 18 }} onClick={() => setShown((n) => n + PAGE)}>Show more ({(list.length - shown).toLocaleString()} left)</button>}

          {list.length === 0 && (
            <div className="empty">
              {mode === 'ready' ? (
                <>
                  <h2>{nFilters || query ? 'No ready drinks match' : 'Nothing you can make outright yet'}</h2>
                  <p>
                    {nFilters || query
                      ? 'Try removing a filter, or look at drinks that need a swap or one more thing.'
                      : 'A drink needs every ingredient on hand. Add more of what you have, or see what you are close to.'}
                  </p>
                  {lists.near.length > 0 && <button className="btn primary" onClick={() => setMode('near')}>See {lists.near.length.toLocaleString()} almost there</button>}
                  {(nFilters > 0 || query) && <button className="btn" style={{ marginLeft: 8 }} onClick={() => setFilters(EMPTY_FILTERS)}>Clear filters</button>}
                </>
              ) : (
                <>
                  <h2>No near misses</h2>
                  <p>Nothing is within {settings.nearMissMax} {settings.nearMissMax === 1 ? 'item' : 'items'} of your bar{nFilters || query ? ' with these filters' : ''}. You can raise that limit in Settings.</p>
                </>
              )}
            </div>
          )}
        </>
      )}

      {showFilters && (
        <FilterSheet filters={filters} onChange={setFilters} onClose={() => setShowFilters(false)} resultCount={list.length} />
      )}
    </div>
  );
}
