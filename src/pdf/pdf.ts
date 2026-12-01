import * as pdfjs from 'pdfjs-dist';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { db } from '../db/db';
import type { Margins, Score } from '../db/types';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

function docOptions() {
  const assetBase = new URL('./pdfjs/', document.baseURI).href;
  return { cMapUrl: assetBase + 'cmaps/', cMapPacked: true, standardFontDataUrl: assetBase + 'standard_fonts/' };
}

export function openPdf(data: ArrayBuffer): Promise<PDFDocumentProxy> {
  // pdf.js transfers (detaches) the buffer, so always hand it a copy
  return pdfjs.getDocument({ ...docOptions(), data: new Uint8Array(data.slice(0)) }).promise;
}

// ---- document cache (LRU) ----
const MAX_DOCS = 6;
const docCache = new Map<string, Promise<PDFDocumentProxy>>();

export function getScoreDoc(score: Pick<Score, 'id' | 'pdfBlobId'>): Promise<PDFDocumentProxy> {
  let p = docCache.get(score.id);
  if (p) {
    docCache.delete(score.id);
    docCache.set(score.id, p);
    return p;
  }
  p = (async () => {
    const blob = await db.blobs.get(score.pdfBlobId);
    if (!blob) throw new Error('PDF missing from library');
    return openPdf(await blob.data.arrayBuffer());
  })();
  docCache.set(score.id, p);
  p.catch(() => docCache.delete(score.id));
  while (docCache.size > MAX_DOCS) {
    const [oldId, old] = docCache.entries().next().value!;
    docCache.delete(oldId);
    old.then((d) => d.destroy()).catch(() => {});
  }
  return p;
}

export function evictScoreDoc(scoreId: string) {
  const p = docCache.get(scoreId);
  docCache.delete(scoreId);
  p?.then((d) => d.destroy()).catch(() => {});
}

// ---- rendering ----

export const NO_MARGINS: Margins = { top: 0, right: 0, bottom: 0, left: 0 };

export interface RenderedPage {
  canvas: HTMLCanvasElement;
  /** CSS pixel size of the displayed (cropped) page */
  cssWidth: number;
  cssHeight: number;
  /** width/height of the uncropped page */
  aspect: number;
}

/**
 * Renders the cropped part of a page so it fits (contain) in boxW x boxH CSS pixels,
 * or exactly boxW wide when fitWidth is set.
 */
export async function renderPage(
  doc: PDFDocumentProxy,
  pageIndex: number,
  boxW: number,
  boxH: number,
  margins: Margins,
  dpr: number,
  fitWidth = false,
): Promise<RenderedPage> {
  const page = await doc.getPage(pageIndex + 1);
  const base = page.getViewport({ scale: 1 });
  const cropW = base.width * (1 - margins.left - margins.right);
  const cropH = base.height * (1 - margins.top - margins.bottom);
  const cssScale = fitWidth ? boxW / cropW : Math.min(boxW / cropW, boxH / cropH);
  const scale = cssScale * dpr;
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(cropW * scale));
  canvas.height = Math.max(1, Math.round(cropH * scale));
  const ctx = canvas.getContext('2d', { alpha: false })!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({
    canvasContext: ctx,
    viewport,
    transform: [1, 0, 0, 1, -margins.left * base.width * scale, -margins.top * base.height * scale],
  }).promise;
  return { canvas, cssWidth: cropW * cssScale, cssHeight: cropH * cssScale, aspect: base.width / base.height };
}

// ---- render cache, used to pre-render neighbouring pages for instant turns ----
// Holds the current view plus the pre-rendered next and previous views.
const MAX_RENDERS = 10;
const renderCache = new Map<string, Promise<RenderedPage>>();
const resolved = new Map<string, RenderedPage>();

/** Synchronous access to an already finished render (lets a page turn paint in the same frame). */
export function peekRender(key: string): RenderedPage | undefined {
  return renderCache.has(key) ? resolved.get(key) : undefined;
}

export function cachedRender(
  key: string,
  make: () => Promise<RenderedPage>,
): Promise<RenderedPage> {
  let p = renderCache.get(key);
  if (p) {
    renderCache.delete(key);
    renderCache.set(key, p);
    return p;
  }
  p = make();
  renderCache.set(key, p);
  p.then((r) => { if (renderCache.get(key) === p) resolved.set(key, r); }, () => renderCache.delete(key));
  while (renderCache.size > MAX_RENDERS) {
    const old = renderCache.keys().next().value!;
    renderCache.delete(old);
    resolved.delete(old);
  }
  return p;
}

export function clearRenderCache() { renderCache.clear(); resolved.clear(); }

// ---- metadata + thumbnail on import ----

export async function inspectPdf(data: ArrayBuffer): Promise<{ pageCount: number; aspect: number; thumbnail: Blob | null }> {
  const doc = await openPdf(data);
  try {
    const page = await doc.getPage(1);
    const vp = page.getViewport({ scale: 1 });
    const scale = 320 / vp.width;
    const tv = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(tv.width);
    canvas.height = Math.round(tv.height);
    const ctx = canvas.getContext('2d', { alpha: false })!;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport: tv }).promise;
    const thumbnail = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.8));
    return { pageCount: doc.numPages, aspect: vp.width / vp.height, thumbnail };
  } finally {
    doc.destroy();
  }
}

/** Page aspect (w/h) of the uncropped page, needed by overlays */
export async function pageAspect(doc: PDFDocumentProxy, pageIndex: number) {
  const vp = (await doc.getPage(pageIndex + 1)).getViewport({ scale: 1 });
  return vp.width / vp.height;
}
