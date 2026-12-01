import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { de } from '../../src/i18n/de';
import { setLang, t, tn } from '../../src/i18n/i18n';

const SRC = path.resolve(__dirname, '../../src');

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return sourceFiles(p);
    return /\.(tsx?|ts)$/.test(e.name) ? [p] : [];
  });
}

/** Every string literal passed to t(…) or tn(…) in the source. */
function usedKeys(): Set<string> {
  const keys = new Set<string>();
  const lit = String.raw`('(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*")`;
  const tRe = new RegExp(String.raw`\bt\(\s*` + lit, 'g');
  const tnRe = new RegExp(String.raw`\btn\([^,]+,\s*` + lit + String.raw`\s*,\s*` + lit, 'g');
  const unquote = (s: string) => s.slice(1, -1).replace(/\\'/g, "'").replace(/\\"/g, '"');
  for (const f of sourceFiles(SRC)) {
    if (f.includes(`${path.sep}i18n${path.sep}`)) continue;
    const code = fs.readFileSync(f, 'utf8');
    for (const m of code.matchAll(tRe)) keys.add(unquote(m[1]));
    for (const m of code.matchAll(tnRe)) { keys.add(unquote(m[1])); keys.add(unquote(m[2])); }
  }
  // strings translated dynamically
  ['Pen', 'Highlighter', 'Eraser', 'Text', 'Stamps', 'Jump link', 'Space', 'Page Down', 'Page Up',
    'off', 'starting…', 'calibrating…', 'active', 'error', 'starting', 'calibrating', 'on'].forEach((k) => keys.add(k));
  return keys;
}

describe('i18n', () => {
  it('has a German translation for every string the app translates', () => {
    const keys = usedKeys();
    expect(keys.size).toBeGreaterThan(250); // the scan really finds the app's strings
    const missing = [...keys].filter((k) => !(k in de));
    expect(missing).toEqual([]);
  });

  it('keeps the same placeholders in German', () => {
    const ph = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join(',');
    const wrong = Object.entries(de).filter(([en, g]) => ph(en) !== ph(g)).map(([en]) => en);
    expect(wrong).toEqual([]);
  });

  it('translates, interpolates and falls back to English', () => {
    setLang('de');
    expect(t('Library')).toBe('Bibliothek');
    expect(tn(1, '{n} score', '{n} scores')).toBe('1 Stück');
    expect(tn(3, '{n} score', '{n} scores')).toBe('3 Stücke');
    expect(t('no such key {x}', { x: 1 })).toBe('no such key 1');
    setLang('en');
    expect(t('Library')).toBe('Library');
  });
});
