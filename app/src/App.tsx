import { useCallback, useState } from 'react';
import { useSettings } from './state/hooks';
import { BarTab } from './ui/BarTab';
import { Frame, Icon, Toast } from './ui/components';
import { DrinksTab } from './ui/DrinksTab';
import { DrinkView } from './ui/DrinkView';
import { HistoryTab } from './ui/HistoryTab';
import { Onboarding } from './ui/Onboarding';
import { SettingsTab } from './ui/SettingsTab';

const TABS = [
  { key: 'bar', label: 'My Bar', icon: 'bar' },
  { key: 'drinks', label: 'Drinks', icon: 'drinks' },
  { key: 'history', label: 'Saved', icon: 'star' },
  { key: 'settings', label: 'Settings', icon: 'settings' },
] as const;
type TabKey = (typeof TABS)[number]['key'];

export function App() {
  const settings = useSettings();
  const [tab, setTab] = useState<TabKey>('drinks');
  const [drinkId, setDrinkId] = useState<number>();
  const [toast, setToast] = useState<string>();
  const notify = useCallback((msg: string) => setToast(msg), []);
  const clearToast = useCallback(() => setToast(undefined), []);

  if (!settings) return <div className="app" />;
  if (!settings.onboarded) return <div className="app onboarding"><Frame /><Onboarding /></div>;

  return (
    <div className="app">
      <Frame />
      {tab === 'bar' && <BarTab notify={notify} onShowDrinks={() => setTab('drinks')} />}
      {tab === 'drinks' && <DrinksTab onOpen={setDrinkId} onGoBar={() => setTab('bar')} />}
      {tab === 'history' && <HistoryTab onOpen={setDrinkId} />}
      {tab === 'settings' && <SettingsTab notify={notify} />}

      <nav className="tabbar" aria-label="Sections">
        <div className="tabbar-inner">
          {TABS.map((t) => (
            <button key={t.key} className="tab" aria-current={tab === t.key ? 'page' : undefined} onClick={() => setTab(t.key)}>
              <Icon name={t.icon} />
              {t.label}
            </button>
          ))}
        </div>
      </nav>

      {drinkId != null && <DrinkView drinkId={drinkId} onBack={() => setDrinkId(undefined)} onOpen={setDrinkId} notify={notify} />}
      {toast && <Toast message={toast} onDone={clearToast} />}
    </div>
  );
}
