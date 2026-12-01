import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import type { Score } from '../../src/db/types';
import { applyBulkPatch, moveItem } from '../../src/db/repo';
import { withDefaults } from '../../src/db/settings';
import { clampMargins, cropViewBox, marginsFor, setCrop } from '../../src/lib/crop';
import { anglesFromMatrix, GestureDetector, thresholdFor, type FaceSample } from '../../src/lib/gesture';
import { titleFromFilename } from '../../src/lib/import';
import { actionForKey, assignKey, removeKey } from '../../src/lib/keys';
import { collectFacets, filterScores, matchesQuery, parseTags, sortScores, EMPTY_FILTER } from '../../src/lib/search';

const score = (p: Partial<Score>): Score => ({
  id: p.title ?? 'x', title: 'x', composer: '', genre: '', key: '', tags: [], instrument: '', notes: '',
  pdfBlobId: 'b', pageCount: 1, aspect: 0.7, crop: null, createdAt: 0, updatedAt: 0, lastPlayedAt: null, ...p,
});

const lib = [
  score({ title: 'Radetzky-Marsch', composer: 'Johann Strauss', key: 'D', genre: 'March', tags: ['gig', 'brass'], createdAt: 3 }),
  score({ title: 'Böhmischer Traum', composer: 'Norbert Gälle', key: 'Bb', genre: 'Polka', tags: ['gig'], createdAt: 2, lastPlayedAt: 50 }),
  score({ title: 'Amazing Grace', composer: '', key: 'G', genre: 'Hymn', tags: ['church'], createdAt: 1, lastPlayedAt: 10 }),
];

describe('search & filters', () => {
  it('matches every term across title, composer, tags and key, ignoring accents and case', () => {
    expect(matchesQuery(lib[1], 'bohmischer')).toBe(true);
    expect(matchesQuery(lib[0], 'strauss gig')).toBe(true);
    expect(matchesQuery(lib[0], 'strauss church')).toBe(false);
    expect(matchesQuery(lib[2], 'hymn')).toBe(true);
  });
  it('filters by tags (all), genre and key', () => {
    expect(filterScores(lib, { ...EMPTY_FILTER, tags: ['gig'] }).map((s) => s.title)).toEqual(['Radetzky-Marsch', 'Böhmischer Traum']);
    expect(filterScores(lib, { ...EMPTY_FILTER, tags: ['gig', 'brass'] })).toHaveLength(1);
    expect(filterScores(lib, { ...EMPTY_FILTER, key: 'G' })[0].title).toBe('Amazing Grace');
  });
  it('sorts by title, composer, recently played and added', () => {
    expect(sortScores(lib, 'title').map((s) => s.title)[0]).toBe('Amazing Grace');
    expect(sortScores(lib, 'composer').map((s) => s.composer)).toEqual(['Johann Strauss', 'Norbert Gälle', '']);
    expect(sortScores(lib, 'lastPlayed')[0].title).toBe('Böhmischer Traum');
    expect(sortScores(lib, 'added')[0].title).toBe('Radetzky-Marsch');
  });
  it('collects facet counts and parses tags', () => {
    expect(collectFacets(lib).tags).toEqual([['brass', 1], ['church', 1], ['gig', 2]]);
    expect(parseTags(' gig, brass ,, gig ')).toEqual(['gig', 'brass']);
  });
  it('derives a title from the file name', () => {
    expect(titleFromFilename('Radetzky_Marsch.PDF')).toBe('Radetzky Marsch');
    expect(titleFromFilename('.pdf')).toBe('Untitled');
  });
});

describe('bulk edit & setlist ordering', () => {
  it('applies set fields and adds/removes tags', () => {
    const r = applyBulkPatch(lib[0], { set: { genre: 'Concert march' }, addTags: ['new'], removeTags: ['brass'] });
    expect(r.genre).toBe('Concert march');
    expect(r.tags.sort()).toEqual(['gig', 'new']);
    expect(r.composer).toBe('Johann Strauss');
  });
  it('moves items', () => {
    expect(moveItem([1, 2, 3, 4], 0, 2)).toEqual([2, 3, 1, 4]);
    expect(moveItem([1, 2, 3], 2, 0)).toEqual([3, 1, 2]);
    expect(moveItem([1, 2, 3], 1, 99)).toEqual([1, 3, 2]);
  });
});

describe('crop', () => {
  it('uses per-page overrides, then the all-pages crop', () => {
    let c = setCrop(null, { top: 0.1, right: 0, bottom: 0.05, left: 0 }, 'all');
    c = setCrop(c, { top: 0.2, right: 0, bottom: 0, left: 0 }, 2);
    expect(marginsFor(c, 0).top).toBe(0.1);
    expect(marginsFor(c, 2).top).toBe(0.2);
    expect(setCrop(c, { top: 0, right: 0, bottom: 0, left: 0 }, 'all').pages).toEqual({});
  });
  it('clamps impossible margins', () => {
    const m = clampMargins({ top: 0.7, bottom: 0.7, left: -1, right: 2 });
    expect(m.top + m.bottom).toBeCloseTo(0.8);
    expect(m.left).toBe(0);
    expect(m.right).toBe(0.8);
  });
  it('computes the overlay viewBox in page-height units', () => {
    expect(cropViewBox({ top: 0.1, right: 0.1, bottom: 0.1, left: 0.1 }, 0.5)).toEqual({ x: 0.05, y: 0.1, w: 0.4, h: 0.8 });
  });
});

describe('pedal keys', () => {
  const map = withDefaults(undefined).pedalKeyMap;
  it('maps default keys', () => {
    expect(actionForKey(map, 'PageDown')).toBe('next');
    expect(actionForKey(map, 'ArrowUp')).toBe('prev');
    expect(actionForKey(map, 'x')).toBeNull();
  });
  it('learning a key moves it between actions', () => {
    const m = assignKey(map, 'prev', 'PageDown');
    expect(actionForKey(m, 'PageDown')).toBe('prev');
    expect(m.next).not.toContain('PageDown');
    expect(removeKey(m, 'prev', 'PageDown').prev).not.toContain('PageDown');
  });
});

describe('face gesture detector', () => {
  const neutral: FaceSample = { yaw: 0, pitch: 0, jawOpen: 0.05, pucker: 0.05 };
  const feedN = (d: GestureDetector, s: FaceSample, n: number, t0: number) => {
    const out = [];
    for (let i = 0; i < n; i++) out.push(d.feed(s, t0 + i * 66));
    return out.filter(Boolean);
  };

  it('calibrates, fires once per movement and needs a return to neutral', () => {
    const d = new GestureDetector({ gesture: 'turn', sensitivity: 0.5, cooldownMs: 500, invert: false });
    expect(feedN(d, neutral, 10, 0)).toEqual([]);
    expect(d.calibrated).toBe(true);
    const th = thresholdFor('turn', 0.5);
    expect(feedN(d, { ...neutral, yaw: th + 2 }, 10, 1000)).toEqual(['next']); // held: only one turn
    expect(feedN(d, neutral, 3, 2000)).toEqual([]);
    expect(feedN(d, { ...neutral, yaw: -(th + 2) }, 3, 3000)).toEqual(['prev']);
  });

  it('respects the cooldown and invert option', () => {
    const d = new GestureDetector({ gesture: 'mouth', sensitivity: 1, cooldownMs: 5000, invert: true });
    feedN(d, neutral, 10, 0);
    expect(d.feed({ ...neutral, jawOpen: 0.9 }, 1000)).toBe('prev');
    d.feed(neutral, 1100);
    expect(d.feed({ ...neutral, jawOpen: 0.9 }, 1200)).toBeNull(); // still cooling down
  });

  it('extracts yaw from a rotation matrix', () => {
    const a = (30 * Math.PI) / 180;
    // column-major rotation about Y
    const m = [Math.cos(a), 0, -Math.sin(a), 0, 0, 1, 0, 0, Math.sin(a), 0, Math.cos(a), 0, 0, 0, 0, 1];
    expect(anglesFromMatrix(m).yaw).toBeCloseTo(30);
    expect(anglesFromMatrix(m).pitch).toBeCloseTo(0);
  });
});
