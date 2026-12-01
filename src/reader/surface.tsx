import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { Margins, Score } from '../db/types';
import { marginsFor, marginsKey } from '../lib/crop';
import { cachedRender, getScoreDoc, peekRender, renderPage, type RenderedPage } from '../pdf/pdf';

export const DPR = () => Math.min(2, window.devicePixelRatio || 1);

export interface Box { w: number; h: number; fitWidth: boolean }

export function renderKey(score: Score, page: number, box: Box) {
  const m = marginsFor(score.crop, page);
  return `${score.id}|${page}|${Math.round(box.w)}x${Math.round(box.h)}|${marginsKey(m)}|${DPR()}|${box.fitWidth ? 'fw' : 'c'}`;
}

export function requestRender(score: Score, page: number, box: Box): Promise<RenderedPage> {
  return cachedRender(renderKey(score, page, box), async () => {
    const doc = await getScoreDoc(score);
    return renderPage(doc, page, box.w, box.h, marginsFor(score.crop, page), DPR(), box.fitWidth);
  });
}

/** Size of the (cropped) page inside the box before the real render is known. */
export function estimateSize(score: Score, page: number, box: Box) {
  const m = marginsFor(score.crop, page);
  const cw = score.aspect * (1 - m.left - m.right);
  const ch = 1 - m.top - m.bottom;
  const s = box.fitWidth ? box.w / cw : Math.min(box.w / cw, box.h / ch);
  return { w: cw * s, h: ch * s };
}

export interface OverlayInfo { score: Score; page: number; aspect: number; margins: Margins; w: number; h: number }

export function PageSurface({ score, page, box, lazy, overlay, testId }: {
  score: Score;
  page: number;
  box: Box;
  lazy?: boolean;
  overlay?: (info: OverlayInfo) => ReactNode;
  testId?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(!lazy);
  const [info, setInfo] = useState<{ key: string; w: number; h: number; aspect: number } | null>(null);
  const key = renderKey(score, page, box);
  const ready = box.w > 20 && box.h > 20 && visible;

  // lazy rendering for the scrolling view
  useEffect(() => {
    if (!lazy || !wrapRef.current) return;
    const io = new IntersectionObserver((es) => setVisible(es.some((e) => e.isIntersecting)), { rootMargin: '150% 0px' });
    io.observe(wrapRef.current);
    return () => io.disconnect();
  }, [lazy]);

  const draw = (r: RenderedPage) => {
    const c = canvasRef.current;
    if (!c) return;
    if (c.width !== r.canvas.width) c.width = r.canvas.width;
    if (c.height !== r.canvas.height) c.height = r.canvas.height;
    c.getContext('2d', { alpha: false })!.drawImage(r.canvas, 0, 0);
    setInfo({ key, w: r.cssWidth, h: r.cssHeight, aspect: r.aspect });
  };

  // already rendered (pre-rendered neighbour)? paint before the browser paints.
  useLayoutEffect(() => {
    if (!ready) return;
    const r = peekRender(key);
    if (r) draw(r);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, ready]);

  useEffect(() => {
    if (!ready || peekRender(key)) return;
    let alive = true;
    requestRender(score, page, box).then((r) => { if (alive) draw(r); }).catch(() => {});
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, ready]);

  const est = estimateSize(score, page, box);
  const current = info?.key === key ? info : null;
  const w = current?.w ?? est.w;
  const h = current?.h ?? est.h;
  const margins = marginsFor(score.crop, page);

  return (
    <div ref={wrapRef} className="surface" style={{ width: w, height: h }} data-page={page} data-testid={testId}>
      <canvas ref={canvasRef} className="pdf" aria-label={`${score.title}, page ${page + 1}`} role="img" />
      {overlay && current && overlay({ score, page, aspect: current.aspect, margins, w, h })}
    </div>
  );
}
