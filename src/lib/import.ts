import { db, newId } from '../db/db';
import type { Score } from '../db/types';
import { inspectPdf } from '../pdf/pdf';
import { t } from '../i18n/i18n';

export function titleFromFilename(name: string): string {
  return name
    .replace(/\.pdf$/i, '')
    .replace(/[_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim() || t('Untitled');
}

export function isPdfBytes(buf: ArrayBuffer) {
  const head = new Uint8Array(buf.slice(0, 1024));
  const text = String.fromCharCode(...head);
  return text.includes('%PDF-');
}

export interface ImportSource { name: string; data: Blob }
export interface ImportResult { imported: Score[]; failed: { name: string; reason: string }[] }

export async function importPdfs(
  sources: ImportSource[],
  meta: Partial<Pick<Score, 'title' | 'composer' | 'tags' | 'folderId'>> = {},
  onProgress?: (done: number, total: number) => void,
): Promise<ImportResult> {
  const imported: Score[] = [];
  const failed: ImportResult['failed'] = [];
  let done = 0;
  for (const src of sources) {
    try {
      const buf = await src.data.arrayBuffer();
      if (!isPdfBytes(buf)) throw new Error(t('not a PDF file'));
      const info = await inspectPdf(buf);
      const now = Date.now();
      const score: Score = {
        id: newId(),
        title: (sources.length === 1 && meta.title) || titleFromFilename(src.name),
        composer: meta.composer ?? '',
        genre: '',
        key: '',
        tags: meta.tags ?? [],
        instrument: '',
        notes: '',
        pdfBlobId: newId(),
        pageCount: info.pageCount,
        aspect: info.aspect,
        crop: null,
        createdAt: now,
        updatedAt: now,
        lastPlayedAt: null,
        folderId: meta.folderId ?? null,
      };
      const pdf = new Blob([buf], { type: 'application/pdf' });
      await db.transaction('rw', db.scores, db.blobs, db.thumbs, async () => {
        await db.blobs.add({ id: score.pdfBlobId, data: pdf });
        if (info.thumbnail) await db.thumbs.put({ scoreId: score.id, data: info.thumbnail });
        await db.scores.add(score);
      });
      imported.push(score);
    } catch (err) {
      failed.push({ name: src.name, reason: (err as Error).message || String(err) });
    }
    onProgress?.(++done, sources.length);
  }
  return { imported, failed };
}

/** Import anything waiting in the share-target inbox (files shared into the PWA). */
export async function importInbox(): Promise<ImportResult | null> {
  const items = await db.inbox.toArray();
  if (!items.length) return null;
  const res = await importPdfs(items.map((i) => ({ name: i.name, data: i.data })));
  await db.inbox.bulkDelete(items.map((i) => i.id));
  return res;
}
