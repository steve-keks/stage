// "Scan" import: turn camera photos into a PDF (pdf-lib). Basic v1: optional
// rotation and a document-style enhancement (grayscale + contrast stretch).
import { PDFDocument } from 'pdf-lib';

export interface ScanPage { id: string; image: Blob; rotation: 0 | 90 | 180 | 270 }

const A4 = { w: 595.28, h: 841.89 };

async function loadBitmap(blob: Blob) {
  return createImageBitmap(blob);
}

/** Rotate + enhance an image, returning a JPEG blob. */
export async function processImage(blob: Blob, rotation: number, enhance: boolean): Promise<Blob> {
  const bmp = await loadBitmap(blob);
  const rotated = rotation % 180 !== 0;
  const maxSide = 2400;
  const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * scale);
  const h = Math.round(bmp.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = rotated ? h : w;
  canvas.height = rotated ? w : h;
  const ctx = canvas.getContext('2d')!;
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((rotation * Math.PI) / 180);
  ctx.drawImage(bmp, -w / 2, -h / 2, w, h);
  bmp.close();
  if (enhance) enhanceDocument(ctx, canvas.width, canvas.height);
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('encode failed'))), 'image/jpeg', 0.88));
}

/** Grayscale + contrast stretch between the 5th and 95th luminance percentile. */
export function enhanceDocument(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const hist = new Uint32Array(256);
  for (let i = 0; i < d.length; i += 4) {
    const y = (d[i] * 299 + d[i + 1] * 587 + d[i + 2] * 114) / 1000;
    d[i] = y;
    hist[y | 0]++;
  }
  const total = d.length / 4;
  let acc = 0, lo = 0, hi = 255;
  for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc > total * 0.05) { lo = v; break; } }
  acc = 0;
  for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc > total * 0.05) { hi = v; break; } }
  const range = Math.max(1, hi - lo);
  for (let i = 0; i < d.length; i += 4) {
    const v = Math.max(0, Math.min(255, ((d[i] - lo) / range) * 255));
    d[i] = d[i + 1] = d[i + 2] = v;
  }
  ctx.putImageData(img, 0, 0);
}

/** Combine JPEG images into an A4-sized PDF (each image fitted to the page). */
export async function imagesToPdf(jpegs: Blob[], title: string): Promise<Blob> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(title);
  pdf.setCreator('Stage');
  for (const jpeg of jpegs) {
    const img = await pdf.embedJpg(new Uint8Array(await jpeg.arrayBuffer()));
    const landscape = img.width > img.height;
    const pw = landscape ? A4.h : A4.w;
    const ph = landscape ? A4.w : A4.h;
    const s = Math.min(pw / img.width, ph / img.height);
    const page = pdf.addPage([pw, ph]);
    page.drawImage(img, { x: (pw - img.width * s) / 2, y: (ph - img.height * s) / 2, width: img.width * s, height: img.height * s });
  }
  const bytes = await pdf.save();
  return new Blob([bytes as BlobPart], { type: 'application/pdf' });
}
