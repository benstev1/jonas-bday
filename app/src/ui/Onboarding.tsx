import { useEffect, useState, type MouseEvent } from 'react';
import { addToBar, requestPersistence, saveSettings } from '../db/db';
import { useBar } from '../state/hooks';
import { Checklist } from './Checklist';
import { PHOTOS } from './photos';
import { isStandalone } from './SettingsTab';

/** Called with the centre of the button he tapped, and the work that saves his bar and opens the app. */
export type FinishIntro = (x: number, y: number, commit: () => Promise<void>) => void;

export function Onboarding({ onFinish }: { onFinish: FinishIntro }) {
  const bar = useBar();
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [done, setDone] = useState(false);
  const toggle = (id: number) => setPicked((prev) => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next; });

  // When the intro is replayed from Settings, start from what's already in the bar.
  const [seeded, setSeeded] = useState(false);
  useEffect(() => {
    if (seeded || !bar) return;
    setSeeded(true);
    if (bar.length) setPicked(new Set(bar.map((b) => b.ingredientId)));
  }, [bar, seeded]);

  const finish = (e: MouseEvent<HTMLButtonElement>) => {
    if (done) return;
    setDone(true);
    const r = e.currentTarget.getBoundingClientRect();
    onFinish(r.left + r.width / 2, r.top + r.height / 2, async () => {
      await addToBar([...picked].map((id) => ({ id })));
      await saveSettings({ onboarded: true });
      void requestPersistence();
    });
  };

  return (
    <>
    <div className="screen">
      <div className="setup-head">
        <img className="setup-photo" src={PHOTOS.pour} alt="Jonas pouring a measure of gin" />
        <h1 className="recipe-title" style={{ fontSize: 34, marginTop: 4 }}>What's in your bar?</h1>
        <p className="muted" style={{ fontSize: 17 }}>
          Tap everything you have. BarCart finds what you can mix from about 6,700 cocktails, and what you're one swap or one bottle away from.
        </p>
        <p className="muted small" style={{ marginTop: 8 }}>Ice, water and sugar are assumed. You can search for anything else, brands included, later.</p>
      </div>

      <Checklist selected={picked} onToggle={toggle} />

      {!isStandalone() && (
        <div className="banner info" style={{ marginTop: 24 }}>
          To install: in Safari, tap Share, then “Add to Home Screen”. Open it from there so your bar is kept safely.
        </div>
      )}
    </div>

    {/* Outside the scrolling screen, which clips to the frame. */}
    <div className="onboard-foot">
      <button className="btn primary block" onClick={finish}>
        {picked.size ? `Start with ${picked.size} ${picked.size === 1 ? 'item' : 'items'}` : 'Skip for now'}
      </button>
    </div>
    </>
  );
}
