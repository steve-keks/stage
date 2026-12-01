import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';
import type { Settings } from './types';

export const DEFAULT_SETTINGS: Settings = {
  id: 'app',
  pedalKeyMap: {
    next: ['ArrowRight', 'ArrowDown', 'PageDown', ' '],
    prev: ['ArrowLeft', 'ArrowUp', 'PageUp'],
  },
  tapZones: true,
  swipe: true,
  displayMode: 'single',
  halfPageTurn: false,
  nightMode: 'off',
  brightness: 1,
  keepAwake: true,
  autoFullscreen: true,
  stylusOnly: 'auto',
  showLinkHotspots: true,
  faceGesture: { enabled: false, gesture: 'turn', sensitivity: 0.5, cooldownMs: 1200, invert: false },
  language: 'auto',
  librarySort: 'title',
  libraryView: 'grid',
};

/** Merge stored settings over defaults so new settings get sane values after upgrades. */
export function withDefaults(s: Partial<Settings> | undefined): Settings {
  return {
    ...DEFAULT_SETTINGS,
    ...s,
    pedalKeyMap: { ...DEFAULT_SETTINGS.pedalKeyMap, ...s?.pedalKeyMap },
    faceGesture: { ...DEFAULT_SETTINGS.faceGesture, ...s?.faceGesture },
    id: 'app',
  };
}

export function useSettings(): Settings {
  const s = useLiveQuery(() => db.settings.get('app'), []);
  return withDefaults(s);
}

export async function getSettings(): Promise<Settings> {
  return withDefaults(await db.settings.get('app'));
}

export async function updateSettings(patch: Partial<Settings>) {
  const current = await getSettings();
  await db.settings.put({ ...current, ...patch, id: 'app' });
}
