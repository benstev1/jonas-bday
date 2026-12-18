import { useMemo, useState, type ReactNode } from 'react';
import { taxonomy } from '../domain/data';
import { capitalize } from '../domain/text';
import { Check, Icon, Sheet } from './components';

const COMMON = taxonomy.ingredients
  .filter((i) => !i.auto && !i.staple)
  .sort((a, b) => (b.uses ?? 0) - (a.uses ?? 0))
  .slice(0, 24)
  .map((i) => i.id);

/**
 * Search-as-you-type ingredient chooser, shared by the bar, staples and "ran
 * out". With `selected`, it stays open and toggles items. Brand names find
 * their ingredient ("Tanqueray" → London dry gin) and are passed back as `via`.
 */
export function IngredientPicker({ title, onPick, onClose, selected, onCustom, extra, suggestions }: {
  title: string;
  onPick: (id: number, via?: string) => void;
  onClose: () => void;
  selected?: Set<number>;
  onCustom?: (text: string) => void;
  extra?: ReactNode;
  suggestions?: number[];
}) {
  const [query, setQuery] = useState('');
  const hits = useMemo(() => taxonomy.search(query, 30), [query]);
  const rows = query.trim() ? hits : (suggestions ?? COMMON).map((id) => ({ id, via: undefined }));
  const category = (id: number) => {
    const key = taxonomy.get(id)?.cat;
    return taxonomy.categories.find((c) => c.key === key)?.label ?? '';
  };

  return (
    <Sheet title={title} onClose={onClose} full footer={selected ? <button className="btn primary block" onClick={onClose}>Done</button> : undefined}>
      <div className="search" style={{ position: 'sticky', top: 0, zIndex: 1, paddingBottom: 10, background: 'var(--bg)' }}>
        <Icon name="search" />
        <input
          className="field" autoFocus type="search" enterKeyHint="search" autoCapitalize="none" autoCorrect="off"
          placeholder="Search bottles, brands, mixers…" value={query} onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      {extra}
      {!query.trim() && <div className="section-title" style={{ marginTop: 6 }}>{suggestions ? 'Suggestions' : 'Most used'}</div>}
      {rows.length > 0 && (
        <ul className="list">
          {rows.map(({ id, via }) => (
            <li key={id} style={{ padding: 0 }}>
              <button className="item row grow" style={{ padding: '8px 14px', minHeight: 50 }} onClick={() => { onPick(id, via); if (!selected) onClose(); }}>
                <div className="grow">
                  <div className="title">{capitalize(taxonomy.name(id))}</div>
                  <div className="sub">{via ? `matches “${via}” · ` : ''}{category(id)}</div>
                </div>
                {selected ? <Check on={selected.has(id)} /> : <span className="muted"><Icon name="plus" /></span>}
              </button>
            </li>
          ))}
        </ul>
      )}
      {query.trim() && rows.length === 0 && (
        <div className="empty">
          <h2>No match for “{query.trim()}”</h2>
          <p>Try a simpler name, like “bourbon” or “orange liqueur”.</p>
          {onCustom && (
            <button className="btn" onClick={() => { onCustom(query.trim()); onClose(); }}>
              Add “{query.trim()}” anyway
            </button>
          )}
        </div>
      )}
    </Sheet>
  );
}
