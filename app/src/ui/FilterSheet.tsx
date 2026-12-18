import { BASE_LABELS, EFFORT_LABELS, STRENGTH_LABELS, STYLE_LABELS, STYLES, TECH_LABELS, type Strength, type Tech } from '../domain/drinks';
import { DIET_LABELS, EMPTY_FILTERS, type Diet, type Filters } from '../domain/filters';
import { BASES } from '../domain/taxonomy';
import { Chip, Sheet, toggle } from './components';

const STRENGTHS: Strength[] = ['zero', 'light', 'medium', 'strong'];
const TECHS: Tech[] = ['shaken', 'stirred', 'built', 'blended'];

export function FilterSheet({ filters, onChange, onClose, resultCount }: {
  filters: Filters; onChange: (f: Filters) => void; onClose: () => void; resultCount: number;
}) {
  const set = (patch: Partial<Filters>) => onChange({ ...filters, ...patch });
  return (
    <Sheet
      title="Filters" onClose={onClose} full
      footer={
        <div className="row">
          <button className="btn" onClick={() => onChange({ ...EMPTY_FILTERS, query: filters.query })}>Clear all</button>
          <button className="btn primary grow" onClick={onClose}>Show {resultCount.toLocaleString()} {resultCount === 1 ? 'drink' : 'drinks'}</button>
        </div>
      }
    >
      <div className="section-title" style={{ marginTop: 4 }}>Base spirit</div>
      <div className="chips">
        {BASES.map((b) => <Chip key={b} on={filters.bases.includes(b)} onClick={() => set({ bases: toggle(filters.bases, b) })}>{BASE_LABELS[b]}</Chip>)}
      </div>

      <div className="section-title">Style</div>
      <div className="chips">
        {STYLES.map((s) => <Chip key={s} on={filters.styles.includes(s)} onClick={() => set({ styles: toggle(filters.styles, s) })}>{STYLE_LABELS[s]}</Chip>)}
      </div>

      <div className="section-title">Strength<span>estimated</span></div>
      <div className="chips">
        {STRENGTHS.map((s) => <Chip key={s} on={filters.strengths.includes(s)} onClick={() => set({ strengths: toggle(filters.strengths, s) })}>{STRENGTH_LABELS[s]}</Chip>)}
      </div>

      <div className="section-title">Method</div>
      <div className="chips">
        {TECHS.map((t) => <Chip key={t} on={filters.techs.includes(t)} onClick={() => set({ techs: toggle(filters.techs, t) })}>{TECH_LABELS[t]}</Chip>)}
      </div>

      <div className="section-title">Ingredients</div>
      <div className="chips">
        <Chip on={filters.maxIngredients == null} onClick={() => set({ maxIngredients: undefined })}>Any</Chip>
        {[3, 4, 5].map((n) => <Chip key={n} on={filters.maxIngredients === n} onClick={() => set({ maxIngredients: filters.maxIngredients === n ? undefined : n })}>{n} or fewer</Chip>)}
      </div>

      <div className="section-title">Effort</div>
      <div className="chips">
        {[1, 2, 3].map((e) => <Chip key={e} on={filters.effort.includes(e)} onClick={() => set({ effort: toggle(filters.effort, e) })}>{EFFORT_LABELS[e]}</Chip>)}
      </div>

      <div className="section-title">Diet<span>from ingredients</span></div>
      <div className="chips">
        {(Object.keys(DIET_LABELS) as Diet[]).map((d) => <Chip key={d} on={filters.diets.includes(d)} onClick={() => set({ diets: toggle(filters.diets, d) })}>{DIET_LABELS[d]}</Chip>)}
      </div>

      <div className="section-title">Saved</div>
      <div className="chips">
        <Chip on={!!filters.favoritesOnly} onClick={() => set({ favoritesOnly: !filters.favoritesOnly })}>★ Favorites only</Chip>
      </div>
    </Sheet>
  );
}
