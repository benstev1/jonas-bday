import { useEffect, useMemo, useState } from 'react';
import { saveSettings } from '../db/db';
import { matcher, taxonomy } from '../domain/data';
import { BASE_LABELS, EFFORT_LABELS, STRENGTH_LABELS, STYLE_LABELS, strengthOf } from '../domain/drinks';
import { activeFilterCount, applyFilters, EMPTY_FILTERS, SORT_LABELS, sortResults, type Filters, type SortKey } from '../domain/filters';
import type { MatchResult } from '../domain/match';
import type { Base } from '../domain/taxonomy';
import { useBar, useDrinkStore, useFavorites, useSettings } from '../state/hooks';
import { Chip, Icon } from './components';
import { FilterSheet } from './FilterSheet';

const PAGE = 40;
const QUICK_BASES: Base[] = ['gin', 'whiskey', 'rum', 'agave', 'vodka', 'brandy'];

const names = (ids: number[]) => ids.map((id) => taxonomy.name(id)).join(' + ');

export function DrinkCard({ result, onOpen, favorite }: { result: MatchResult; onOpen: () => void; favorite: boolean }) {
  const d = result.drink;
  const makes = result.subs.filter((s) => s.kind === 'make');
  const swaps = result.subs.filter((s) => s.kind === 'swap');
  return (
    <button className="card recipe-card" onClick={onOpen}>
      <h3>{favorite && <span className="fav-dot" aria-label="Favorite">★ </span>}{d.title}</h3>
      <div className="meta">
        <span><b>{d.required.length}</b> ingredients</span>
        <span>{STRENGTH_LABELS[strengthOf(d.stdDrinks)]}</span>
        {d.base && <span>{BASE_LABELS[d.base]}</span>}
        <span>{EFFORT_LABELS[d.effort]}</span>
      </div>
      {(d.styles.length > 0 || (result.status === 'ready' && makes.length > 0)) && (
        <div className="chips">
          {result.status === 'ready' && makes.length > 0 && <span className="chip static warn">Prep: {makes.map((m) => taxonomy.name(m.missing)).join(', ')}</span>}
          {d.styles.filter((s) => s !== 'zero-proof' || d.styles.length === 1).slice(0, 2).map((s) => <span key={s} className="chip static">{STYLE_LABELS[s]}</span>)}
        </div>
      )}
      {result.status === 'near' && (
        <div className="needs">
          {result.need.length > 0 && <div className="buy">Need: {result.need.map((id) => taxonomy.name(id)).join(', ')}</div>}
          {swaps.map((s) => (
            <div key={s.missing} className="swap">Use {names(s.use)} instead of {taxonomy.name(s.missing)}{s.quality === 'good' ? '' : ' (works, a bit different)'}</div>
          ))}
          {makes.map((s) => <div key={s.missing} className="make">Make {taxonomy.name(s.missing)} from {names(s.use)}</div>)}
        </div>
      )}
    </button>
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
        <div>
          <h1>Drinks</h1>
          <div className="screen-sub">From {bar.length} {bar.length === 1 ? 'thing' : 'things'} in your bar and {store.drinks.length.toLocaleString()} recipes</div>
        </div>
      </div>

      {bar.length === 0 ? (
        <div className="empty">
          <h2>Your bar is empty</h2>
          <p>Add what you have and the drinks you can make will show up here.</p>
          <button className="btn primary" onClick={onGoBar}>Stock the bar</button>
        </div>
      ) : (
        <>
          <div className="segmented" role="group" aria-label="Which drinks to show">
            <button aria-pressed={mode === 'ready'} onClick={() => setMode('ready')}>Ready now<span className="count">{lists.ready.length.toLocaleString()}</span></button>
            <button aria-pressed={mode === 'near'} onClick={() => setMode('near')}>Almost there<span className="count">{lists.near.length.toLocaleString()}</span></button>
          </div>

          <div className="search" style={{ marginTop: 12 }}>
            <Icon name="search" />
            <input className="field" type="search" placeholder="Search by name" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>

          <div className="chips scroll" style={{ marginTop: 10 }}>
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

          {mode === 'near' && list.length > 0 && (
            <p className="muted small" style={{ margin: '12px 4px 0' }}>
              Drinks you can make with a swap, or with {settings.nearMissMax === 1 ? 'one more thing' : `up to ${settings.nearMissMax} more things`}. Fewest bottles needed first.
            </p>
          )}

          <div style={{ marginTop: 14 }}>
            {list.slice(0, shown).map((m) => <DrinkCard key={m.drink.id} result={m} favorite={favorites.has(m.drink.id)} onOpen={() => onOpen(m.drink.id)} />)}
            {list.length > shown && <button className="btn block" onClick={() => setShown((n) => n + PAGE)}>Show more ({(list.length - shown).toLocaleString()} left)</button>}
          </div>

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
