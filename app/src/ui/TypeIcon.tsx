import type { ReactNode } from 'react';
import { TYPE_LABELS, type DrinkType } from '../domain/drinks';

/** Glassware line icons, one per cocktail type (24×24, drawn with the current color). */
const GLASS: Record<DrinkType, ReactNode> = {
  // coupe
  sour: <><path d="M3.5 6.5h17c0 4-3.8 6.5-8.5 6.5s-8.5-2.5-8.5-6.5z" /><path d="M12 13v7M8 20.5h8M5 8.5h14" /></>,
  // collins glass with straw
  highball: <><path d="M7.5 5h9l-1 15.5h-7z" /><path d="M8 10h8M13.5 12.5 17.5 2.5" /></>,
  // rocks glass with a big cube
  'spirit-forward': <><path d="M4.5 8h15l-1.6 12.5H6.1z" /><path d="M9 11.5h6v6H9z" /></>,
  // flute with bubbles
  sparkling: <><path d="M9 2.5h6v6.5a3 3 0 0 1-6 0z" /><path d="M12 12v8.5M9 20.5h6" /><path d="M11 6.5h.01M13 4.8h.01M12.6 8.4h.01" strokeWidth="2.4" /></>,
  // tiki mug
  tiki: <><path d="M6 4h10.5l-.8 16.5H6.8z" /><path d="M16.3 8h1.7a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2h-2.2" /><path d="M8.5 8.5h1.6M12.4 8.5H14M8.8 15c1.4 1 3.5 1 4.9 0M11.2 10.5v2" /></>,
  // glass topped with cream
  creamy: <><path d="M6.5 11h11l-1.4 9.5H7.9z" /><path d="M5.5 11a2.5 2.5 0 0 1 2.8-2.9 3.8 3.8 0 0 1 7.4 0A2.5 2.5 0 0 1 18.5 11" /></>,
  // rocks glass with an orange wheel on the rim
  bitter: <><path d="M4 9.5h12.5l-1.4 11H5.4z" /><circle cx="17" cy="7" r="3.5" /><path d="M17 3.5v7M13.5 7h7" /></>,
  // mug with steam
  hot: <><path d="M4.5 10h11v5.5a4.5 4.5 0 0 1-4.5 4.5h-2a4.5 4.5 0 0 1-4.5-4.5z" /><path d="M15.5 11.5h1.5a2.5 2.5 0 0 1 0 5h-1.5M8 7c0-1 1-1 1-2s-1-1-1-2M12 7c0-1 1-1 1-2s-1-1-1-2" /></>,
  // shot glass
  shot: <><path d="M6.5 8h11l-1.3 12H7.8z" /><path d="M7 12.5h10" /></>,
  // tumbler with a mint sprig
  'zero-proof': <><path d="M5 9h11l-1.3 11.5H6.3z" /><path d="M14.5 7c0-2.6 2-4.5 5-4.5 0 3-2 4.5-5 4.5zM14.5 7l2.8-2.6" /></>,
  // martini with olive
  cocktail: <><path d="M4 5h16l-8 8.5z" /><path d="M12 13.5v7M8 20.5h8" /><circle cx="10" cy="8" r="1.4" /><path d="M10.9 7.1 15 3" /></>,
};

export function TypeIcon({ type }: { type: DrinkType }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {GLASS[type]}
    </svg>
  );
}

/** The type icon in a round gold-rimmed medallion, labelled for screen readers. */
export function TypeBadge({ type, large }: { type: DrinkType; large?: boolean }) {
  return (
    <span className={'type-badge' + (large ? ' large' : '')} role="img" aria-label={TYPE_LABELS[type]} title={TYPE_LABELS[type]}>
      <TypeIcon type={type} />
    </span>
  );
}
