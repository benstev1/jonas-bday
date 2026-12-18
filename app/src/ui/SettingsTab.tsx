import { useEffect, useRef, useState } from 'react';
import { exportAll, importAll, requestPersistence, saveSettings, storageStatus, type Backup } from '../db/db';
import { taxonomy } from '../domain/data';
import { capitalize } from '../domain/text';
import { useDrinkStore, useSettingsOrDefault } from '../state/hooks';
import { Switch } from './components';
import { IngredientPicker } from './IngredientPicker';
import { PHOTOS } from './photos';

const BACKUP_NUDGE_DAYS = 21;

export function isStandalone(): boolean {
  return window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
}

export function SettingsTab({ notify }: { notify: (msg: string) => void }) {
  const settings = useSettingsOrDefault();
  const { store } = useDrinkStore();
  const [editingStaples, setEditingStaples] = useState(false);
  const [storage, setStorage] = useState<{ persisted: boolean; usedMB?: number }>();
  const [confirmImport, setConfirmImport] = useState<Backup>();
  const [error, setError] = useState<string>();
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => { void storageStatus().then(setStorage); }, []);

  const doExport = async () => {
    setError(undefined);
    const backup = await exportAll();
    const name = `bar-cart-backup-${backup.exportedAt.slice(0, 10)}.json`;
    const file = new File([JSON.stringify(backup)], name, { type: 'application/json' });
    try {
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: 'Bar Cart backup' });
      } else {
        const url = URL.createObjectURL(file);
        const a = Object.assign(document.createElement('a'), { href: url, download: name });
        a.click();
        URL.revokeObjectURL(url);
      }
      notify('Backup created');
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setError("Couldn't share the backup file.");
    }
  };

  const pickImport = async (files: FileList | null) => {
    setError(undefined);
    const file = files?.[0];
    if (fileInput.current) fileInput.current.value = '';
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as Backup;
      if (parsed?.app !== 'bar-cart') throw new Error();
      setConfirmImport(parsed);
    } catch {
      setError('That file is not a Bar Cart backup.');
    }
  };

  const sinceBackup = settings.lastBackupAt ? Math.floor((Date.now() - settings.lastBackupAt) / 86400000) : undefined;
  const staples = settings.staples.filter((id) => taxonomy.get(id));

  return (
    <div className="screen">
      <div className="screen-head"><h1>Settings</h1></div>
      {error && <div className="banner error" style={{ marginBottom: 12 }}>{error}</div>}

      <div className="section-title" style={{ marginTop: 0 }}>Staples<span>always assumed to be on hand</span></div>
      <div className="card" style={{ padding: 14 }}>
        <div className="chips" style={{ gap: 6 }}>
          {staples.length === 0 && <span className="muted">None. Every ingredient must be in your bar.</span>}
          {staples.map((id) => <span key={id} className="chip static">{capitalize(taxonomy.name(id))}</span>)}
        </div>
        <button className="btn small" style={{ marginTop: 12 }} onClick={() => setEditingStaples(true)}>Edit staples</button>
      </div>

      <div className="section-title">Almost there</div>
      <div className="card stack" style={{ padding: 14 }}>
        <div>Show drinks that need up to this many more things</div>
        <div className="segmented">
          {([1, 2, 3] as const).map((n) => (
            <button key={n} aria-pressed={settings.nearMissMax === n} onClick={() => void saveSettings({ nearMissMax: n })}>{n}</button>
          ))}
        </div>
        <div className="row">
          <div className="grow">
            <div style={{ fontWeight: 600 }}>Count homemade syrups as ready</div>
            <div className="small muted">A drink that needs simple syrup shows as ready if you have sugar, with a prep note.</div>
          </div>
          <Switch on={settings.makeCountsAsReady} onChange={(on) => void saveSettings({ makeCountsAsReady: on })} label="Count homemade syrups as ready" />
        </div>
      </div>

      <div className="section-title">Bar tools &amp; units</div>
      <div className="card stack" style={{ padding: 14 }}>
        <div className="row">
          <div className="grow">
            <div style={{ fontWeight: 600 }}>I have a blender</div>
            <div className="small muted">Off hides frozen and blended drinks.</div>
          </div>
          <Switch on={settings.hasBlender} onChange={(on) => void saveSettings({ hasBlender: on })} label="I have a blender" />
        </div>
        <div className="row">
          <div className="grow" style={{ fontWeight: 600 }}>Measurements</div>
          <div className="segmented" style={{ minWidth: 140 }}>
            {(['oz', 'ml'] as const).map((u) => (
              <button key={u} aria-pressed={settings.units === u} onClick={() => void saveSettings({ units: u })}>{u}</button>
            ))}
          </div>
        </div>
      </div>

      <div className="section-title">Backup<span>{sinceBackup == null ? 'never backed up' : sinceBackup === 0 ? 'backed up today' : `last backup ${sinceBackup} days ago`}</span></div>
      <div className="card stack" style={{ padding: 14 }}>
        {(sinceBackup == null || sinceBackup > BACKUP_NUDGE_DAYS) && (
          <div className="banner">Your bar is stored only on this phone, and iOS can clear app data when space runs low. Save a backup now and then.</div>
        )}
        <div className="row">
          <button className="btn grow" onClick={() => void doExport()}>Save a backup</button>
          <button className="btn grow" onClick={() => fileInput.current?.click()}>Restore</button>
        </div>
        <input ref={fileInput} type="file" accept="application/json,.json" hidden onChange={(e) => void pickImport(e.target.files)} />
        <div className="row small muted">
          <div className="grow">
            {storage?.persisted ? 'Storage is protected from automatic clearing.' : 'Storage may be cleared by the system if space runs low.'}
            {storage?.usedMB != null ? ` Using ${storage.usedMB} MB.` : ''}
          </div>
          {storage && !storage.persisted && (
            <button className="btn small" onClick={async () => { const ok = await requestPersistence(); setStorage(await storageStatus()); notify(ok ? 'Storage is now protected' : 'The system declined. Keep backups.'); }}>
              Protect
            </button>
          )}
        </div>
      </div>

      <div className="section-title">About</div>
      <div className="card small muted" style={{ padding: 14 }}>
        <div>{store ? `${store.drinks.length.toLocaleString()} drinks · data ${store.version}` : 'Drink data not loaded'}</div>
        <div>{taxonomy.ingredients.length} ingredients known</div>
        <div>{isStandalone() ? 'Installed on your Home Screen.' : 'Tip: in Safari, tap Share, then Add to Home Screen to install.'}</div>
        <div style={{ marginTop: 6 }}>Recipes are from Difford's Guide via a public dataset, for personal use. Strength and diet labels are estimates. Please drink responsibly.</div>
      </div>
      <button className="btn block" style={{ marginTop: 16 }} onClick={() => void saveSettings({ onboarded: false })}>Replay the birthday intro</button>

      <figure className="keepsake">
        <div className="keepsake-photo"><img src={PHOTOS.crew} alt="Jonas and two friends celebrating with bottles" loading="lazy" /></div>
        <figcaption>Here's to many more.</figcaption>
      </figure>

      {editingStaples && (
        <IngredientPicker
          title="Staples" selected={new Set(settings.staples)} onClose={() => setEditingStaples(false)}
          suggestions={taxonomy.ingredients.filter((i) => i.staple || i.suggest).map((i) => i.id)}
          onPick={(id) => void saveSettings({ staples: settings.staples.includes(id) ? settings.staples.filter((s) => s !== id) : [...settings.staples, id] })}
        />
      )}

      {confirmImport && (
        <div className="sheet-backdrop" onClick={() => setConfirmImport(undefined)}>
          <div className="sheet" role="alertdialog" aria-label="Restore backup" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-head"><h2>Replace everything on this phone?</h2></div>
            <div className="sheet-body">
              <p>Restoring the backup from {new Date(confirmImport.exportedAt).toLocaleDateString()} replaces your current bar, favorites, history and settings. This cannot be undone.</p>
            </div>
            <div className="sheet-foot row">
              <button className="btn grow" onClick={() => setConfirmImport(undefined)}>Cancel</button>
              <button
                className="btn danger grow"
                onClick={async () => {
                  try { await importAll(confirmImport); notify('Backup restored'); } catch (e) { setError((e as Error).message); }
                  setConfirmImport(undefined);
                }}
              >
                Replace
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
