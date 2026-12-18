import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { App } from './App';
import './ui/styles.css';

// Display font. Loaded from public/fonts so the font file can be swapped without a code change.
const fonts = document.createElement('link');
fonts.rel = 'stylesheet';
fonts.href = `${import.meta.env.BASE_URL}fonts/fonts.css`;
document.head.append(fonts);

// New versions install in the background and take over on the next launch.
registerSW({ immediate: true });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
