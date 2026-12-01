import type { Settings } from '../db/types';
import { t } from '../i18n/i18n';

export type TurnAction = 'next' | 'prev';

export function actionForKey(map: Settings['pedalKeyMap'], key: string): TurnAction | null {
  if (map.next.includes(key)) return 'next';
  if (map.prev.includes(key)) return 'prev';
  return null;
}

/** Assign a learned key to an action, removing it from the other action. */
export function assignKey(map: Settings['pedalKeyMap'], action: TurnAction, key: string): Settings['pedalKeyMap'] {
  const other: TurnAction = action === 'next' ? 'prev' : 'next';
  return {
    [action]: map[action].includes(key) ? map[action] : [...map[action], key],
    [other]: map[other].filter((k) => k !== key),
  } as Settings['pedalKeyMap'];
}

export function removeKey(map: Settings['pedalKeyMap'], action: TurnAction, key: string): Settings['pedalKeyMap'] {
  return { ...map, [action]: map[action].filter((k) => k !== key) };
}

const LABELS: Record<string, string> = {
  ' ': 'Space', ArrowRight: '→', ArrowLeft: '←', ArrowUp: '↑', ArrowDown: '↓',
  PageDown: 'Page Down', PageUp: 'Page Up', Enter: 'Enter', Backspace: 'Backspace',
  MediaTrackNext: 'Media Next', MediaTrackPrevious: 'Media Prev', AudioVolumeUp: 'Volume +', AudioVolumeDown: 'Volume −',
};
export const keyLabel = (k: string) => (LABELS[k] ? t(LABELS[k]) : k.length === 1 ? k.toUpperCase() : k);

/** Keys we never let the learn mode capture, so the user can still escape. */
export const RESERVED_KEYS = new Set(['Escape', 'Tab', 'Shift', 'Control', 'Alt', 'Meta']);
