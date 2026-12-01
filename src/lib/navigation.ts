// Pure page-turn logic. A "step" is one screenful within a score; its meaning
// depends on the view mode. Positions span a queue of entries (a setlist or a
// single score), so turning past the last step goes to the next entry.

import type { DisplayMode } from '../db/types';

export type ViewMode = 'single' | 'spread' | 'half' | 'scroll';

export interface QueueEntry { pageCount: number; startPage?: number }
export interface Pos { entry: number; step: number }

export interface View {
  /** pages that are (partially) visible, in display order */
  pages: number[];
  /** half-page turn: page shown in the top half and in the bottom half */
  half?: { top: number; bottom: number };
}

export function effectiveMode(display: DisplayMode, halfPageTurn: boolean): ViewMode {
  if (display === 'single' && halfPageTurn) return 'half';
  return display;
}

export function stepCount(mode: ViewMode, pageCount: number): number {
  const n = Math.max(1, pageCount);
  switch (mode) {
    case 'spread': return Math.ceil(n / 2);
    case 'half': return 2 * n - 1;
    default: return n;
  }
}

export function stepForPage(mode: ViewMode, page: number): number {
  switch (mode) {
    case 'spread': return Math.floor(page / 2);
    case 'half': return 2 * page;
    default: return page;
  }
}

/** The page the reader is "on" at a step (for mode switches, jump links, return stack). */
export function pageForStep(mode: ViewMode, step: number): number {
  switch (mode) {
    case 'spread': return step * 2;
    case 'half': return Math.floor(step / 2); // keep the page still being read
    default: return step;
  }
}

/**
 * Half-page turns: step s shows the top half of page ceil(s/2) and the bottom
 * half of page floor(s/2). So "next" first replaces the top half with the next
 * page, then the bottom half.
 */
export function viewForStep(mode: ViewMode, pageCount: number, step: number): View {
  const n = Math.max(1, pageCount);
  const s = Math.max(0, Math.min(step, stepCount(mode, n) - 1));
  switch (mode) {
    case 'spread': {
      const first = s * 2;
      return { pages: first + 1 < n ? [first, first + 1] : [first] };
    }
    case 'half': {
      const top = Math.ceil(s / 2);
      const bottom = Math.floor(s / 2);
      return { pages: top === bottom ? [top] : [top, bottom], half: { top, bottom } };
    }
    default:
      return { pages: [s] };
  }
}

export function clampPage(page: number | undefined, pageCount: number) {
  return Math.max(0, Math.min(page ?? 0, Math.max(0, pageCount - 1)));
}

export function startPos(entry: number, queue: QueueEntry[], mode: ViewMode): Pos {
  const e = queue[entry];
  return { entry, step: stepForPage(mode, clampPage(e?.startPage, e?.pageCount ?? 1)) };
}

export function nextPos(pos: Pos, queue: QueueEntry[], mode: ViewMode): Pos | null {
  const e = queue[pos.entry];
  if (!e) return null;
  if (pos.step < stepCount(mode, e.pageCount) - 1) return { entry: pos.entry, step: pos.step + 1 };
  if (pos.entry < queue.length - 1) return startPos(pos.entry + 1, queue, mode);
  return null;
}

export function prevPos(pos: Pos, queue: QueueEntry[], mode: ViewMode): Pos | null {
  if (pos.step > 0) return { entry: pos.entry, step: pos.step - 1 };
  if (pos.entry > 0) {
    const prev = queue[pos.entry - 1];
    return { entry: pos.entry - 1, step: stepCount(mode, prev.pageCount) - 1 };
  }
  return null;
}

/** Convert a position when the view mode changes, keeping the current page. */
export function convertPos(pos: Pos, from: ViewMode, to: ViewMode): Pos {
  return { entry: pos.entry, step: stepForPage(to, pageForStep(from, pos.step)) };
}

export const samePos = (a: Pos, b: Pos) => a.entry === b.entry && a.step === b.step;
