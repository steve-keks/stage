import { useSyncExternalStore } from 'react';

// Hash routes:
//   #/library  #/library/:folderId  #/setlists  #/setlist/:id  #/settings
//   #/read/score/:id   #/read/setlist/:id/:entryIndex

const parse = () => location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
let cache = location.hash;
let parsed = parse();

function subscribe(cb: () => void) {
  window.addEventListener('hashchange', cb);
  return () => window.removeEventListener('hashchange', cb);
}

function snapshot() {
  if (location.hash !== cache) { cache = location.hash; parsed = parse(); }
  return parsed;
}

export function useRoute(): string[] {
  return useSyncExternalStore(subscribe, snapshot);
}

export function navigate(path: string) {
  location.hash = path.startsWith('#') ? path : `#${path.startsWith('/') ? '' : '/'}${path}`;
}

/** Update the URL without triggering a route change (e.g. remember reader position). */
export function replaceRoute(path: string) {
  history.replaceState(history.state, '', `#${path}`);
  cache = location.hash;
  parsed = parse();
}
