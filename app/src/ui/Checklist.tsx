import { useMemo } from 'react';
import { popular, taxonomy } from '../domain/data';
import { capitalize } from '../domain/text';

const SECTIONS: { cat: string; limit: number }[] = [
  { cat: 'spirits', limit: 22 },
  { cat: 'liqueurs', limit: 24 },
  { cat: 'wine', limit: 12 },
  { cat: 'bitters', limit: 5 },
  { cat: 'mixers', limit: 9 },
  { cat: 'juices', limit: 9 },
  { cat: 'fresh', limit: 14 },
  { cat: 'syrups', limit: 10 },
  { cat: 'dairy', limit: 4 },
  { cat: 'pantry', limit: 8 },
  { cat: 'beer', limit: 4 },
];

/**
 * Tap-to-toggle grid of the ingredients used by the most drinks, grouped by
 * section. The fast way to stock a bar without typing.
 */
export function Checklist({ selected, onToggle }: { selected: Set<number>; onToggle: (id: number) => void }) {
  const groups = useMemo(
    () => SECTIONS.map(({ cat, limit }) => ({
      cat,
      label: taxonomy.categories.find((c) => c.key === cat)?.label ?? cat,
      ids: popular(cat, limit),
    })).filter((g) => g.ids.length),
    [],
  );
  return (
    <>
      {groups.map((g) => (
        <section key={g.cat}>
          <div className="section-title">{g.label}</div>
          <div className="chips">
            {g.ids.map((id) => (
              <button key={id} className="chip" aria-pressed={selected.has(id)} onClick={() => onToggle(id)}>
                {capitalize(taxonomy.name(id))}
              </button>
            ))}
          </div>
        </section>
      ))}
    </>
  );
}
