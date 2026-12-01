import type { Score, Settings } from '../db/types';

export interface LibraryFilter {
  query: string;
  tags: string[];
  genre: string | null;
  key: string | null;
}

export const EMPTY_FILTER: LibraryFilter = { query: '', tags: [], genre: null, key: null };

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function haystack(s: Score) {
  return norm([s.title, s.composer, s.key, s.genre, s.instrument, ...s.tags].join(' \u0001 '));
}

/** Every whitespace-separated term must match somewhere in title/composer/tags/key/genre/instrument. */
export function matchesQuery(s: Score, query: string) {
  const terms = norm(query).split(/\s+/).filter(Boolean);
  if (!terms.length) return true;
  const h = haystack(s);
  return terms.every((t) => h.includes(t));
}

export function filterScores(scores: Score[], f: LibraryFilter): Score[] {
  return scores.filter((s) =>
    matchesQuery(s, f.query)
    && f.tags.every((t) => s.tags.includes(t))
    && (!f.genre || s.genre === f.genre)
    && (!f.key || s.key === f.key));
}

const cmp = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true });

export function sortScores(scores: Score[], sort: Settings['librarySort']): Score[] {
  const arr = scores.slice();
  switch (sort) {
    case 'composer':
      return arr.sort((a, b) => cmp(a.composer || '￿', b.composer || '￿') || cmp(a.title, b.title));
    case 'lastPlayed':
      return arr.sort((a, b) => (b.lastPlayedAt ?? 0) - (a.lastPlayedAt ?? 0) || cmp(a.title, b.title));
    case 'added':
      return arr.sort((a, b) => b.createdAt - a.createdAt);
    default:
      return arr.sort((a, b) => cmp(a.title, b.title));
  }
}

export interface Facets { tags: [string, number][]; genres: [string, number][]; keys: [string, number][] }

export function collectFacets(scores: Score[]): Facets {
  const count = (vals: string[]) => {
    const m = new Map<string, number>();
    vals.filter(Boolean).forEach((v) => m.set(v, (m.get(v) ?? 0) + 1));
    return [...m.entries()].sort((a, b) => cmp(a[0], b[0]));
  };
  return {
    tags: count(scores.flatMap((s) => s.tags)),
    genres: count(scores.map((s) => s.genre)),
    keys: count(scores.map((s) => s.key)),
  };
}

export function parseTags(input: string): string[] {
  return [...new Set(input.split(',').map((t) => t.trim()).filter(Boolean))];
}
