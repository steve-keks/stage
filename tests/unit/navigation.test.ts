import { describe, expect, it } from 'vitest';
import {
  convertPos, effectiveMode, nextPos, pageForStep, prevPos, startPos, stepCount, stepForPage, viewForStep,
  type Pos, type QueueEntry,
} from '../../src/lib/navigation';

const queue: QueueEntry[] = [{ pageCount: 3 }, { pageCount: 2, startPage: 1 }, { pageCount: 1 }];

function walk(mode: Parameters<typeof nextPos>[2], q = queue) {
  const seen: string[] = [];
  let p: Pos | null = startPos(0, q, mode);
  while (p) {
    const v = viewForStep(mode, q[p.entry].pageCount, p.step);
    seen.push(`${p.entry}:${v.half ? `${v.half.top}/${v.half.bottom}` : v.pages.join('+')}`);
    p = nextPos(p, q, mode);
  }
  return seen;
}

describe('navigation', () => {
  it('single page: turns through a setlist, crossing into the next piece', () => {
    expect(walk('single')).toEqual(['0:0', '0:1', '0:2', '1:1', '2:0']);
  });

  it('respects per-entry start page but allows going back before it', () => {
    const p = startPos(1, queue, 'single');
    expect(p).toEqual({ entry: 1, step: 1 });
    expect(prevPos(p, queue, 'single')).toEqual({ entry: 1, step: 0 });
  });

  it('going back from the first page lands on the last view of the previous piece', () => {
    expect(prevPos({ entry: 1, step: 0 }, queue, 'single')).toEqual({ entry: 0, step: 2 });
    expect(prevPos({ entry: 1, step: 0 }, queue, 'spread')).toEqual({ entry: 0, step: 1 });
    expect(prevPos({ entry: 0, step: 0 }, queue, 'single')).toBeNull();
  });

  it('spreads pair pages per piece; a piece always starts on the left', () => {
    expect(walk('spread', [{ pageCount: 3 }, { pageCount: 2 }])).toEqual(['0:0+1', '0:2', '1:0+1']);
  });

  it('half-page turns replace the top half first, then the bottom half', () => {
    expect(walk('half', [{ pageCount: 3 }])).toEqual(['0:0/0', '0:1/0', '0:1/1', '0:2/1', '0:2/2']);
    expect(stepCount('half', 3)).toBe(5);
    expect(stepCount('half', 1)).toBe(1);
  });

  it('half mode only applies to the single-page layout', () => {
    expect(effectiveMode('single', true)).toBe('half');
    expect(effectiveMode('spread', true)).toBe('spread');
    expect(effectiveMode('scroll', true)).toBe('scroll');
  });

  it('keeps the current page when switching modes', () => {
    expect(convertPos({ entry: 0, step: 3 }, 'single', 'spread')).toEqual({ entry: 0, step: 1 });
    expect(convertPos({ entry: 0, step: 1 }, 'spread', 'single')).toEqual({ entry: 0, step: 2 });
    expect(convertPos({ entry: 0, step: 3 }, 'half', 'single')).toEqual({ entry: 0, step: 1 });
    for (const m of ['single', 'spread', 'half', 'scroll'] as const) {
      expect(pageForStep(m, stepForPage(m, 4))).toBe(m === 'spread' ? 4 : 4);
    }
  });

  it('end of the queue returns null', () => {
    expect(nextPos({ entry: 2, step: 0 }, queue, 'single')).toBeNull();
  });
});
