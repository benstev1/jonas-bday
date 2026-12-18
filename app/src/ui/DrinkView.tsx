import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo, useState } from 'react';
import { db, logMade, saveSettings, toggleFavorite } from '../db/db';
import { matcher, taxonomy } from '../domain/data';
import { BASE_LABELS, EFFORT_LABELS, STRENGTH_LABELS, STYLE_LABELS, TECH_LABELS, strengthOf, type Drink } from '../domain/drinks';
import { DIET_LABELS, fitsDiet, type Diet } from '../domain/filters';
import { capitalize } from '../domain/text';
import { useBar, useDrinkStore, useSettingsOrDefault } from '../state/hooks';
import { Check, Icon, Page, Sheet } from './components';
import { IngredientPicker } from './IngredientPicker';
import { formatAmount } from './units';

const names = (ids: number[]) => ids.map((id) => taxonomy.name(id)).join(' + ');

function rootTitle(t: string): string {
  return t.toLowerCase().replace(/\(.*?\)/g, ' ').replace(/\bcocktail\b/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
}

/** Method text as steps: one sentence each, keeping "(…)" asides attached. */
function methodSteps(method: string): string[] {
  return method
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!])\s+(?=[A-Z(])/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function MadeItSheet({ drink, owned, staples, onClose, onSaved }: {
  drink: Drink; owned: number[]; staples: number[]; onClose: () => void; onSaved: (ranOut: number) => void;
}) {
  const used = useMemo(
    () => matcher.barItemsUsed(drink, owned, staples).sort((a, b) =>
      Number(!!taxonomy.get(b)?.perishable) - Number(!!taxonomy.get(a)?.perishable) || taxonomy.name(a).localeCompare(taxonomy.name(b))),
    [drink, owned, staples],
  );
  const [extra, setExtra] = useState<number[]>([]);
  const [out, setOut] = useState<Set<number>>(new Set());
  const [picking, setPicking] = useState(false);
  const [saving, setSaving] = useState(false);
  const flip = (id: number) => setOut((prev) => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  const items = [...used, ...extra.filter((id) => !used.includes(id))];
  const others = owned.filter((id) => !items.includes(id));

  const save = async () => {
    setSaving(true);
    await logMade({ drinkId: drink.id, title: drink.title, ranOutIds: [...out] });
    onSaved(out.size);
  };

  return (
    <>
      <Sheet
        title="Cheers! Run out of anything?" onClose={onClose}
        footer={
          <button className="btn primary block" disabled={saving} onClick={save}>
            {out.size ? `Save and remove ${out.size} from my bar` : 'Nope, just save it'}
          </button>
        }
      >
        <p className="muted small" style={{ margin: '0 4px 12px' }}>Tick anything you finished, like the last lime. It comes off your bar so suggestions stay accurate.</p>
        {items.length > 0 ? (
          <ul className="list">
            {items.map((id) => (
              <li key={id} style={{ padding: 0 }}>
                <button className="item row grow" style={{ padding: '8px 14px', minHeight: 50 }} onClick={() => flip(id)} aria-pressed={out.has(id)}>
                  <Check on={out.has(id)} />
                  <span className="grow title">{capitalize(taxonomy.name(id))}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : <p className="muted center" style={{ padding: 16 }}>This drink only used staples.</p>}
        {others.length > 0 && <button className="btn ghost block" style={{ marginTop: 8 }} onClick={() => setPicking(true)}>Ran out of something else?</button>}
      </Sheet>
      {picking && (
        <IngredientPicker
          title="What else ran out?" suggestions={others} selected={new Set(extra.filter((id) => out.has(id)))}
          onClose={() => setPicking(false)}
          onPick={(id) => {
            if (!owned.includes(id)) return;
            setExtra((prev) => (prev.includes(id) ? prev : [...prev, id]));
            flip(id);
          }}
        />
      )}
    </>
  );
}

export function DrinkView({ drinkId, onBack, onOpen, notify }: {
  drinkId: number; onBack: () => void; onOpen: (id: number) => void; notify: (msg: string) => void;
}) {
  const { store } = useDrinkStore();
  const bar = useBar();
  const settings = useSettingsOrDefault();
  const drink = store?.byId.get(drinkId);
  const favorite = useLiveQuery(() => db.favorites.get(drinkId), [drinkId]);
  const [scale, setScale] = useState(1);
  const [madeIt, setMadeIt] = useState(false);

  const owned = useMemo(() => (bar ?? []).map((p) => p.ingredientId), [bar]);
  const labels = useMemo(() => new Map((bar ?? []).filter((p) => p.label).map((p) => [p.ingredientId, p.label!])), [bar]);
  const explain = useMemo(() => matcher.explain(owned, settings.staples), [owned, settings.staples]);
  const variations = useMemo(() => {
    if (!store || !drink) return [];
    const root = rootTitle(drink.title);
    return store.drinks.filter((d) => d.id !== drink.id && rootTitle(d.title) === root).slice(0, 8);
  }, [store, drink]);

  if (store && !drink) {
    return <Page onBack={onBack}><div className="empty"><h2>Drink not found</h2><p>It isn't in the current drink data.</p></div></Page>;
  }
  if (!drink) return <Page onBack={onBack}><div className="empty"><div className="spinner" /></div></Page>;

  const diets = (Object.keys(DIET_LABELS) as Diet[]).filter((d) => fitsDiet(drink.dietMask, d) && d === 'vegan');
  const techs = drink.techs.filter((t) => t !== 'special');
  let needCount = 0;

  return (
    <Page
      onBack={onBack}
      actions={
        <button
          className="icon-btn" aria-label={favorite ? 'Remove from favorites' : 'Add to favorites'} aria-pressed={!!favorite}
          style={favorite ? { color: 'var(--accent)' } : undefined}
          onClick={async () => notify((await toggleFavorite(drink.id, drink.title)) ? 'Saved to favorites' : 'Removed from favorites')}
        >
          <Icon name="star" />
        </button>
      }
      footer={<button className="btn primary block" onClick={() => setMadeIt(true)}><Icon name="check" />I made this</button>}
    >
      <h1 className="recipe-title">{drink.title}</h1>
      <div className="meta">
        {drink.glass && <span><b>{drink.glass}</b></span>}
        {techs.length > 0 && <span>{techs.map((t) => TECH_LABELS[t]).join(', ')}</span>}
        <span>{EFFORT_LABELS[drink.effort]}</span>
      </div>
      <div className="chips" style={{ marginTop: 10, gap: 6 }}>
        <span className="chip static">
          {STRENGTH_LABELS[strengthOf(drink.stdDrinks)]}{drink.stdDrinks > 0 ? ` · about ${drink.stdDrinks} std ${drink.stdDrinks === 1 ? 'drink' : 'drinks'}` : ''}
        </span>
        {drink.base && <span className="chip static">{BASE_LABELS[drink.base]}</span>}
        {drink.styles.filter((s) => s !== 'zero-proof').map((s) => <span key={s} className="chip static">{STYLE_LABELS[s]}</span>)}
        {diets.map((d) => <span key={d} className="chip static good">{DIET_LABELS[d]}</span>)}
      </div>

      <div className="section-title" style={{ alignItems: 'center' }}>
        Ingredients
        <div className="row" style={{ gap: 6, textTransform: 'none', letterSpacing: 0 }}>
          <div className="segmented" style={{ padding: 2 }}>
            {(['oz', 'ml'] as const).map((u) => (
              <button key={u} style={{ minHeight: 30, padding: '0 10px' }} aria-pressed={settings.units === u} onClick={() => void saveSettings({ units: u })}>{u}</button>
            ))}
          </div>
          <div className="stepper" aria-label="Number of drinks">
            <button aria-label="Fewer drinks" onClick={() => setScale(Math.max(1, scale - 1))}>−</button>
            <span>×{scale}</span>
            <button aria-label="More drinks" onClick={() => setScale(Math.min(12, scale + 1))}>+</button>
          </div>
        </div>
      </div>
      <div className="card" style={{ padding: '4px 14px' }}>
        <ul className="ingredients">
          {drink.lines.map((line, i) => {
            const have = line.ids.length > 0 && explain.has(line.ids);
            const sub = !have && line.ids.length ? explain.substituteFor(line.ids) : undefined;
            const kind = have ? 'have' : sub ? sub.kind : line.optional ? 'opt' : 'need';
            if (kind === 'need') needCount++;
            const by = have ? explain.coveredBy(line.ids) : undefined;
            const byName = by != null ? labels.get(by) ?? taxonomy.name(by) : undefined;
            const showBy = byName && !line.text.toLowerCase().includes(byName.toLowerCase()) && !line.ids.includes(by!);
            const amount = formatAmount(line.qty, line.unit, settings.units, scale);
            return (
              <li key={i}>
                <span className={`mark ${kind}`} aria-label={{ have: 'Have', swap: 'Swap', make: 'Make', opt: 'Optional', need: 'Need' }[kind]}>
                  {{ have: '✓', swap: '⇄', make: '⚗', opt: '·', need: '!' }[kind]}
                </span>
                <div className="grow">
                  <div>{amount && <b className="amount">{amount} </b>}{line.text}</div>
                  {showBy && <div className="note">Using your {byName}</div>}
                  {kind === 'swap' && sub && (
                    <div className="note swap">Use {names(sub.use)} instead{sub.quality === 'ok' ? ' (works, a bit different)' : ''}{sub.note ? `. ${sub.note}` : ''}</div>
                  )}
                  {kind === 'make' && sub && (
                    <div className="note make">Make it from {names(sub.use)}{sub.note ? `: ${sub.note}` : ''}</div>
                  )}
                  {kind === 'need' && <div className="note need">Not in your bar</div>}
                  {kind === 'opt' && <div className="note">Optional{have ? '' : ', not in your bar'}</div>}
                </div>
              </li>
            );
          })}
        </ul>
      </div>
      {needCount > 0 && <p className="muted small" style={{ margin: '8px 4px 0' }}>You'd need {needCount === 1 ? 'one more thing' : `${needCount} more things`} for this one.</p>}
      {drink.garnish && <p className="small" style={{ margin: '10px 4px 0' }}><span className="muted">Garnish:</span> {drink.garnish}</p>}

      <div className="section-title">Method</div>
      <div className="card" style={{ padding: '2px 14px' }}>
        <ol className="steps">
          {methodSteps(drink.method).map((s, i) => <li key={i}><span className="step-n">{i + 1}</span><div className="grow">{s}</div></li>)}
        </ol>
      </div>

      {variations.length > 0 && (
        <>
          <div className="section-title">Other versions</div>
          <ul className="list">
            {variations.map((v) => (
              <li key={v.id} style={{ padding: 0 }}>
                <button className="item row grow" style={{ padding: '10px 14px' }} onClick={() => onOpen(v.id)}>
                  <div className="grow title">{v.title}</div>
                  <span className="muted"><Icon name="chevron" /></span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="muted small center" style={{ marginTop: 16 }}>Recipe from Difford's Guide. Strength is an estimate.</p>

      {madeIt && (
        <MadeItSheet
          drink={drink} owned={owned} staples={settings.staples} onClose={() => setMadeIt(false)}
          onSaved={(n) => { setMadeIt(false); notify(n ? `Saved. Removed ${n} from your bar` : 'Saved to your history'); onBack(); }}
        />
      )}
    </Page>
  );
}
