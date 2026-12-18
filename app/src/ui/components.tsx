import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

const paths: Record<string, ReactNode> = {
  bar: <><path d="M10 3h4v3.5c1.8.8 3 2.6 3 4.7V21H7v-9.8c0-2.1 1.2-3.9 3-4.7z" /><path d="M7 14h10" /></>,
  drinks: <><path d="M4 4h16l-8 9z" /><path d="M12 13v7M8 20h8M15 4l3-2" /></>,
  star: <path d="m12 3.5 2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z" />,
  grid: <><rect x="4" y="4" width="7" height="7" rx="1.5" /><rect x="13" y="4" width="7" height="7" rx="1.5" /><rect x="4" y="13" width="7" height="7" rx="1.5" /><rect x="13" y="13" width="7" height="7" rx="1.5" /></>,
  history: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  settings: <><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  back: <path d="M15 5l-7 7 7 7" />,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  trash: <><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" /></>,
  filter: <path d="M4 6h16M7 12h10M10 18h4" />,
  paste: <><rect x="6" y="5" width="12" height="16" rx="2" /><path d="M9 5V3h6v2M9 11h6M9 15h4" /></>,
  chevron: <path d="M9 5l7 7-7 7" />,
  swap: <path d="M7 7h11l-3-3M17 17H6l3 3" />,
  share: <><path d="M12 15V3M8 7l4-4 4 4" /><path d="M5 12v8h14v-8" /></>,
  sort: <path d="M7 5v14M7 19l-3-3M7 19l3-3M17 19V5M17 5l-3 3M17 5l3 3" />,
};

export function Icon({ name }: { name: keyof typeof paths | string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths[name]}
    </svg>
  );
}

export function Sheet({ title, onClose, children, footer, full }: {
  title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; full?: boolean;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  // Rendered at the top of the document so it isn't clipped by the framed, scrolling screen it opens from.
  return createPortal(
    <div className="sheet-backdrop" onClick={onClose}>
      <div className={'sheet' + (full ? ' full' : '')} role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><Icon name="close" /></button>
        </div>
        <div className="sheet-body">{children}</div>
        {footer && <div className="sheet-foot">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

/** The thin gold line around the screen edge. */
export function Frame() {
  return <div className="frame" aria-hidden="true" />;
}

export function Page({ title, onBack, children, footer, actions }: {
  title?: string; onBack: () => void; children: ReactNode; footer?: ReactNode; actions?: ReactNode;
}) {
  return (
    <div className="page">
      <div className="page-inner">
        <div className="page-bar">
          <button className="icon-btn" onClick={onBack} aria-label="Back"><Icon name="back" /></button>
          <div className="title">{title}</div>
          {actions}
        </div>
        <div className="page-main">
          <Frame />
          <div className="page-body">{children}</div>
        </div>
        {footer && <div className="page-foot">{footer}</div>}
      </div>
    </div>
  );
}

export function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return <button className="chip" aria-pressed={on} onClick={onClick}>{children}</button>;
}

export function Switch({ on, onChange, label }: { on: boolean; onChange: (on: boolean) => void; label: string }) {
  return <button className="switch" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} />;
}

export function Check({ on }: { on: boolean }) {
  return <span className="check" data-on={on}><Icon name="check" /></span>;
}

export function Toast({ message, onDone }: { message: string; onDone: () => void }) {
  useEffect(() => {
    const t = setTimeout(onDone, 2600);
    return () => clearTimeout(t);
  }, [message, onDone]);
  return <div className="toast" role="status">{message}</div>;
}

export function toggle<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}
