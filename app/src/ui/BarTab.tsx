import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo, useState } from 'react';
import { addToBar, db, removeFromBar } from '../db/db';
import { matcher, taxonomy } from '../domain/data';
import { capitalize, normalizeName } from '../domain/text';
import { useBar, useDrinkStore, useSettingsOrDefault } from '../state/hooks';
import { Checklist } from './Checklist';
import { Icon, Sheet } from './components';
import { IngredientPicker } from './IngredientPicker';

export function BarTab({ notify, onShowDrinks }: { notify: (msg: string) => void; onShowDrinks: () => void }) {
  const bar = useBar();
  const custom = useLiveQuery(() => db.custom.toArray(), []);
  const recentlyOut = useLiveQuery(() => db.recentlyOut.orderBy('removedAt').reverse().limit(12).toArray(), []);
  const settings = useSettingsOrDefault();
  const { store } = useDrinkStore();
  const [adding, setAdding] = useState<'search' | 'checklist'>();
  const [filter, setFilter] = useState('');

  const owned = useMemo(() => new Set((bar ?? []).map((p) => p.ingredientId)), [bar]);
  const readyCount = useMemo(() => {
    if (!store || !bar) return undefined;
    return matcher.match(store.drinks, owned, settings.staples, { nearMissMax: 0, makeCountsAsReady: settings.makeCountsAsReady })
      .ready.filter((m) => settings.hasBlender || !m.drink.techs.includes('blended')).length;
  }, [store, bar, owned, settings.staples, settings.makeCountsAsReady, settings.hasBlender]);

  const groups = useMemo(() => {
    const q = normalizeName(filter);
    return taxonomy.categories
      .map((cat) => ({
        ...cat,
        items: (bar ?? [])
          .filter((p) => taxonomy.get(p.ingredientId)?.cat === cat.key)
          .filter((p) => !q || normalizeName(taxonomy.name(p.ingredientId) + ' ' + (p.label ?? '')).includes(q))
          .sort((a, b) => taxonomy.name(a.ingredientId).localeCompare(taxonomy.name(b.ingredientId))),
      }))
      .filter((g) => g.items.length);
  }, [bar, filter]);

  if (!bar) return <div className="screen" />;

  const toggle = async (id: number, via?: string) => {
    if (owned.has(id)) await removeFromBar([id], false);
    else await addToBar([{ id, label: via && normalizeName(via) !== normalizeName(taxonomy.name(id)) ? capitalize(via) : undefined }]);
  };

  return (
    <div className="screen">
      <div className="screen-head">
        <div>
          <h1>My Bar</h1>
          <div className="screen-sub">
            {bar.length} {bar.length === 1 ? 'bottle or ingredient' : 'bottles and ingredients'}
          </div>
        </div>
        <button className="icon-btn solid" aria-label="Search and add" onClick={() => setAdding('search')}><Icon name="plus" /></button>
      </div>

      {bar.length > 0 && readyCount != null && (
        <button className="card ready-banner" onClick={onShowDrinks}>
          <div className="grow">
            <b>{readyCount.toLocaleString()}</b> {readyCount === 1 ? 'drink' : 'drinks'} you can make right now
          </div>
          <Icon name="chevron" />
        </button>
      )}

      <div className="row" style={{ marginTop: 18 }}>
        <button className="btn grow" onClick={() => setAdding('checklist')}><Icon name="grid" />Quick add</button>
        <button className="btn grow" onClick={() => setAdding('search')}><Icon name="search" />Search</button>
      </div>

      {bar.length === 0 && (custom?.length ?? 0) === 0 ? (
        <div className="empty">
          <h2>Your bar is empty</h2>
          <p>Tap Quick add and pick the bottles, mixers and fresh things you have. Brands work in search too.</p>
        </div>
      ) : (
        <>
          {bar.length > 10 && (
            <div className="search" style={{ marginTop: 18 }}>
              <Icon name="search" />
              <input className="field" type="search" placeholder="Find in your bar" value={filter} onChange={(e) => setFilter(e.target.value)} />
            </div>
          )}
          {groups.map((g) => (
            <section key={g.key}>
              <div className="section-title">{g.label}<span>{g.items.length}</span></div>
              <ul className="list">
                {g.items.map((p) => (
                  <li key={p.ingredientId}>
                    <div className="grow">
                      <div className="title">{p.label ?? capitalize(taxonomy.name(p.ingredientId))}</div>
                      {p.label && <div className="sub">{capitalize(taxonomy.name(p.ingredientId))}</div>}
                    </div>
                    <button
                      className="btn small" aria-label={`Ran out of ${taxonomy.name(p.ingredientId)}`}
                      onClick={async () => { await removeFromBar([p.ingredientId]); notify(`Removed ${taxonomy.name(p.ingredientId)}`); }}
                    >
                      Out
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {filter && groups.length === 0 && <div className="empty"><p>Nothing in your bar matches “{filter}”.</p></div>}

          {custom && custom.length > 0 && !filter && (
            <section>
              <div className="section-title">Other items<span>not used for matching</span></div>
              <ul className="list">
                {custom.map((c) => (
                  <li key={c.id}>
                    <div className="grow title">{capitalize(c.name)}</div>
                    <button className="icon-btn" aria-label={`Remove ${c.name}`} onClick={() => db.custom.delete(c.id!)}><Icon name="trash" /></button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}

      {recentlyOut && recentlyOut.length > 0 && !filter && (
        <section>
          <div className="section-title">Recently ran out<span>tap to add back</span></div>
          <div className="chips">
            {recentlyOut.map((r) => (
              <button key={r.ingredientId} className="chip" onClick={async () => { await addToBar([{ id: r.ingredientId }]); notify(`Added ${taxonomy.name(r.ingredientId)}`); }}>
                <Icon name="plus" />{capitalize(taxonomy.name(r.ingredientId))}
              </button>
            ))}
          </div>
        </section>
      )}

      {adding === 'search' && (
        <IngredientPicker
          title="Add to your bar"
          selected={owned}
          onClose={() => setAdding(undefined)}
          onPick={(id, via) => void toggle(id, via)}
          onCustom={async (name) => { await db.custom.add({ name, addedAt: Date.now() }); notify(`Added “${name}”`); }}
        />
      )}
      {adding === 'checklist' && (
        <Sheet title="Quick add" full onClose={() => setAdding(undefined)} footer={<button className="btn primary block" onClick={() => setAdding(undefined)}>Done</button>}>
          <p className="muted small" style={{ margin: '0 4px 4px' }}>Tap everything you have. The most-used ingredients are here; search finds the rest, brands included.</p>
          <Checklist selected={owned} onToggle={(id) => void toggle(id)} />
        </Sheet>
      )}
    </div>
  );
}
