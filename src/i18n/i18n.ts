// Minimal i18n: English source strings are the keys; `de` maps them to German.
// Missing translations fall back to English (a unit test checks there are none).
import { useSyncExternalStore } from 'react';
import { de } from './de';

export type Lang = 'en' | 'de';
export type LangSetting = 'auto' | Lang;

export function systemLang(): Lang {
  const l = typeof navigator !== 'undefined' ? navigator.language || 'en' : 'en';
  return l.toLowerCase().startsWith('de') ? 'de' : 'en';
}

// German is the default (matches DEFAULT_SETTINGS.language); avoids an English flash before settings load
let current: Lang = 'de';
const listeners = new Set<() => void>();

export function setLang(l: Lang) {
  if (l === current) return;
  current = l;
  if (typeof document !== 'undefined') document.documentElement.lang = l;
  listeners.forEach((f) => f());
}

export const getLang = () => current;
export const resolveLang = (s: LangSetting | undefined): Lang => (!s || s === 'auto' ? systemLang() : s);

export function t(s: string, vars?: Record<string, string | number>): string {
  let out = current === 'de' ? de[s] ?? s : s;
  if (vars) out = out.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
  return out;
}

/** Singular/plural helper: tn(n, '{n} score', '{n} scores'). */
export const tn = (n: number, one: string, many: string) => t(n === 1 ? one : many, { n });

export function useLang(): Lang {
  return useSyncExternalStore(
    (cb) => { listeners.add(cb); return () => { listeners.delete(cb); }; },
    () => current,
    () => current,
  );
}

export const locale = () => (current === 'de' ? 'de-DE' : undefined);
