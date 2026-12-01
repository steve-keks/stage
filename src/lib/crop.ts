import type { Crop, Margins } from '../db/types';

export const ZERO: Margins = { top: 0, right: 0, bottom: 0, left: 0 };
const MAX_TOTAL = 0.8; // never crop away more than 80% in one direction

export function marginsFor(crop: Crop | null | undefined, pageIndex: number): Margins {
  return crop?.pages?.[pageIndex] ?? crop?.all ?? ZERO;
}

export function clampMargins(m: Margins): Margins {
  const c = (v: number) => Math.max(0, Math.min(MAX_TOTAL, Number.isFinite(v) ? v : 0));
  let { top, right, bottom, left } = { top: c(m.top), right: c(m.right), bottom: c(m.bottom), left: c(m.left) };
  if (top + bottom > MAX_TOTAL) { const k = MAX_TOTAL / (top + bottom); top *= k; bottom *= k; }
  if (left + right > MAX_TOTAL) { const k = MAX_TOTAL / (left + right); left *= k; right *= k; }
  return { top, right, bottom, left };
}

export function setCrop(crop: Crop | null, margins: Margins, scope: 'all' | number): Crop {
  const base: Crop = crop ?? { all: ZERO, pages: {} };
  const m = clampMargins(margins);
  if (scope === 'all') return { all: m, pages: {} };
  return { ...base, pages: { ...base.pages, [scope]: m } };
}

export const marginsKey = (m: Margins) => `${m.top.toFixed(4)},${m.right.toFixed(4)},${m.bottom.toFixed(4)},${m.left.toFixed(4)}`;

/**
 * Overlay coordinate system: x is in units of page height (0..aspect), y in 0..1.
 * Returns the SVG viewBox for the visible (cropped) region of a page.
 */
export function cropViewBox(m: Margins, aspect: number) {
  return {
    x: m.left * aspect,
    y: m.top,
    w: (1 - m.left - m.right) * aspect,
    h: 1 - m.top - m.bottom,
  };
}
