// Single-file backup: a zip with manifest.json + the original PDFs + thumbnails.
import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate';
import { db } from '../db/db';
import { t } from '../i18n/i18n';
import type { Annotation, Folder, JumpLink, Layer, Score, Settings, Setlist } from '../db/types';

export const BACKUP_FORMAT = 'stage-backup';
export const BACKUP_VERSION = 1;

export interface BackupManifest {
  format: typeof BACKUP_FORMAT;
  version: number;
  exportedAt: string;
  scores: Score[];
  layers: Layer[];
  annotations: Annotation[];
  links: JumpLink[];
  setlists: Setlist[];
  /** added with folders; optional so older backups (without it) still import */
  folders?: Folder[];
  settings: Settings | null;
}

export interface BackupContents {
  manifest: BackupManifest;
  pdfs: Record<string, Uint8Array>;     // pdfBlobId -> bytes
  thumbs: Record<string, Uint8Array>;   // scoreId -> jpeg bytes
}

// ---------- pure (de)serialisation (unit tested) ----------

export function packBackup(c: BackupContents): Uint8Array {
  const files: Zippable = {
    'manifest.json': [strToU8(JSON.stringify(c.manifest)), { level: 6 }],
  };
  for (const [id, bytes] of Object.entries(c.pdfs)) files[`pdfs/${id}.pdf`] = [bytes, { level: 0 }];
  for (const [id, bytes] of Object.entries(c.thumbs)) files[`thumbs/${id}.jpg`] = [bytes, { level: 0 }];
  return zipSync(files);
}

export function unpackBackup(zip: Uint8Array): BackupContents {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(zip);
  } catch {
    throw new Error(t('This file is not a Stage backup (not a zip archive).'));
  }
  const raw = files['manifest.json'];
  if (!raw) throw new Error(t('This file is not a Stage backup (manifest.json missing).'));
  const manifest = JSON.parse(strFromU8(raw)) as BackupManifest;
  if (manifest.format !== BACKUP_FORMAT) throw new Error(t('This file is not a Stage backup.'));
  if (manifest.version > BACKUP_VERSION) throw new Error(t('This backup was made by a newer version of Stage.'));
  const pdfs: Record<string, Uint8Array> = {};
  const thumbs: Record<string, Uint8Array> = {};
  for (const [name, bytes] of Object.entries(files)) {
    let m = /^pdfs\/(.+)\.pdf$/.exec(name);
    if (m) pdfs[m[1]] = bytes;
    m = /^thumbs\/(.+)\.jpg$/.exec(name);
    if (m) thumbs[m[1]] = bytes;
  }
  const missing = manifest.scores.filter((s) => !pdfs[s.pdfBlobId]);
  if (missing.length) throw new Error(t('Backup is incomplete: {n} PDF(s) missing.', { n: missing.length }));
  return { manifest, pdfs, thumbs };
}

// ---------- database side ----------

const bytesOf = async (b: Blob) => new Uint8Array(await b.arrayBuffer());

export async function exportBackup(): Promise<Blob> {
  const [scores, layers, annotations, links, setlists, settings, blobs, thumbs, folders] = await Promise.all([
    db.scores.toArray(), db.layers.toArray(), db.annotations.toArray(), db.links.toArray(),
    db.setlists.toArray(), db.settings.get('app'), db.blobs.toArray(), db.thumbs.toArray(), db.folders.toArray(),
  ]);
  const pdfs: Record<string, Uint8Array> = {};
  for (const b of blobs) pdfs[b.id] = await bytesOf(b.data);
  const th: Record<string, Uint8Array> = {};
  for (const t of thumbs) th[t.scoreId] = await bytesOf(t.data);
  const zip = packBackup({
    manifest: {
      format: BACKUP_FORMAT, version: BACKUP_VERSION, exportedAt: new Date().toISOString(),
      scores, layers, annotations, links, setlists, folders, settings: settings ?? null,
    },
    pdfs,
    thumbs: th,
  });
  return new Blob([zip as BlobPart], { type: 'application/zip' });
}

/**
 * merge: add/overwrite items with the same id, keep everything else.
 * replace: wipe the library first.
 */
export async function importBackup(file: Blob, mode: 'merge' | 'replace') {
  const { manifest: m, pdfs, thumbs } = unpackBackup(new Uint8Array(await file.arrayBuffer()));
  await db.transaction('rw', [db.scores, db.blobs, db.thumbs, db.layers, db.annotations, db.links, db.setlists, db.settings, db.folders], async () => {
    if (mode === 'replace') {
      await Promise.all([db.scores.clear(), db.blobs.clear(), db.thumbs.clear(), db.layers.clear(),
        db.annotations.clear(), db.links.clear(), db.setlists.clear(), db.folders.clear()]);
    }
    await db.blobs.bulkPut(Object.entries(pdfs).map(([id, bytes]) =>
      ({ id, data: new Blob([bytes as BlobPart], { type: 'application/pdf' }) })));
    await db.thumbs.bulkPut(Object.entries(thumbs).map(([scoreId, bytes]) =>
      ({ scoreId, data: new Blob([bytes as BlobPart], { type: 'image/jpeg' }) })));
    await db.scores.bulkPut(m.scores);
    await db.layers.bulkPut(m.layers);
    await db.annotations.bulkPut(m.annotations);
    await db.links.bulkPut(m.links);
    await db.setlists.bulkPut(m.setlists);
    if (m.folders) await db.folders.bulkPut(m.folders);
    if (mode === 'replace' && m.settings) await db.settings.put(m.settings);
  });
  return { scores: m.scores.length, setlists: m.setlists.length };
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
