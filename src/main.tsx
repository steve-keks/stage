import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { UiProvider } from './ui/ui';
import { desktop } from './lib/desktop';
import './styles.css';

// Ask the browser not to evict our IndexedDB (the whole library lives there).
navigator.storage?.persist?.().catch(() => {});

// Service worker for offline use + share target (not in the Electron shell, which is offline anyway).
if (!desktop && 'serviceWorker' in navigator && location.protocol.startsWith('http')) {
  import('virtual:pwa-register').then(({ registerSW }) => registerSW({ immediate: true })).catch(() => {});
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <UiProvider>
      <App />
    </UiProvider>
  </StrictMode>,
);
