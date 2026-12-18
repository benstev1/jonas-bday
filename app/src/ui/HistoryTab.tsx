import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { db } from '../db/db';
import { taxonomy } from '../domain/data';
import { Icon } from './components';

function when(ts: number): string {
  const days = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(ts).setHours(0, 0, 0, 0)) / 86400000);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days} days ago`;
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: days > 300 ? 'numeric' : undefined });
}

export function HistoryTab({ onOpen }: { onOpen: (drinkId: number) => void }) {
  const favorites = useLiveQuery(() => db.favorites.orderBy('addedAt').reverse().toArray(), []);
  const log = useLiveQuery(() => db.made.orderBy('madeAt').reverse().limit(200).toArray(), []);
  const [mode, setMode] = useState<'favorites' | 'made'>('favorites');
  if (!log || !favorites) return <div className="screen" />;

  return (
    <div className="screen">
      <div className="screen-head">
        <div>
          <h1>Saved</h1>
          <div className="screen-sub">Your favorites and what you've made</div>
        </div>
      </div>
      <div className="segmented" role="group" aria-label="Which list to show">
        <button aria-pressed={mode === 'favorites'} onClick={() => setMode('favorites')}>Favorites<span className="count">{favorites.length}</span></button>
        <button aria-pressed={mode === 'made'} onClick={() => setMode('made')}>Made<span className="count">{log.length}</span></button>
      </div>

      {mode === 'favorites' && (favorites.length === 0 ? (
        <div className="empty">
          <h2>No favorites yet</h2>
          <p>Tap the star on any drink to keep it here.</p>
        </div>
      ) : (
        <ul className="list" style={{ marginTop: 14 }}>
          {favorites.map((f) => (
            <li key={f.drinkId} style={{ padding: 0 }}>
              <button className="item row grow" style={{ padding: '10px 14px' }} onClick={() => onOpen(f.drinkId)}>
                <div className="grow title">{f.title}</div>
                <span className="muted"><Icon name="chevron" /></span>
              </button>
            </li>
          ))}
        </ul>
      ))}

      {mode === 'made' && (log.length === 0 ? (
        <div className="empty">
          <h2>Nothing made yet</h2>
          <p>Open a drink and tap “I made this” when it's poured. It shows up here so you can make it again.</p>
        </div>
      ) : (
        <ul className="list" style={{ marginTop: 14 }}>
          {log.map((entry) => (
            <li key={entry.id} style={{ padding: 0 }}>
              <button className="item row grow" style={{ padding: '10px 14px' }} onClick={() => onOpen(entry.drinkId)}>
                <div className="grow">
                  <div className="title">{entry.title}</div>
                  <div className="sub">
                    {when(entry.madeAt)}
                    {entry.ranOutIds.length > 0 && ` · ran out of ${entry.ranOutIds.map((id) => taxonomy.name(id)).join(', ')}`}
                  </div>
                </div>
                <span className="muted"><Icon name="chevron" /></span>
              </button>
            </li>
          ))}
        </ul>
      ))}
    </div>
  );
}
