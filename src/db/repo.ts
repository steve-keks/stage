import { db, newId } from './db';
import { t } from '../i18n/i18n';
import { canMoveFolder, folderMap } from '../lib/folders';
import type { Annotation, Folder, JumpLink, Layer, Score, Setlist, SetlistEntry } from './types';

// ---------------- scores ----------------

export type ScoreMeta = Pick<Score, 'title' | 'composer' | 'genre' | 'key' | 'tags' | 'instrument' | 'notes'>;

export async function updateScore(id: string, patch: Partial<Score>) {
  await db.scores.update(id, { ...patch, updatedAt: Date.now() });
}

export interface BulkPatch {
  set?: Partial<Pick<Score, 'composer' | 'genre' | 'key' | 'instrument'>>;
  addTags?: string[];
  removeTags?: string[];
}

export function applyBulkPatch(score: Score, patch: BulkPatch): Score {
  const tags = new Set(score.tags);
  patch.addTags?.forEach((t) => tags.add(t));
  patch.removeTags?.forEach((t) => tags.delete(t));
  return { ...score, ...patch.set, tags: [...tags], updatedAt: Date.now() };
}

export async function bulkUpdateScores(ids: string[], patch: BulkPatch) {
  await db.transaction('rw', db.scores, async () => {
    const scores = (await db.scores.bulkGet(ids)).filter(Boolean) as Score[];
    await db.scores.bulkPut(scores.map((s) => applyBulkPatch(s, patch)));
  });
}

/** Deletes scores with everything that belongs to them, and removes them from setlists. */
export async function deleteScores(ids: string[]) {
  const idSet = new Set(ids);
  await db.transaction('rw', [db.scores, db.blobs, db.thumbs, db.layers, db.annotations, db.links, db.setlists], async () => {
    const scores = (await db.scores.bulkGet(ids)).filter(Boolean) as Score[];
    await db.blobs.bulkDelete(scores.map((s) => s.pdfBlobId));
    await db.thumbs.bulkDelete(ids);
    await db.layers.where('scoreId').anyOf(ids).delete();
    await db.annotations.where('scoreId').anyOf(ids).delete();
    await db.links.where('scoreId').anyOf(ids).delete();
    await db.scores.bulkDelete(ids);
    const setlists = await db.setlists.toArray();
    for (const sl of setlists) {
      const entries = sl.entries.filter((e) => !idSet.has(e.scoreId));
      if (entries.length !== sl.entries.length) await db.setlists.update(sl.id, { entries, updatedAt: Date.now() });
    }
  });
}

export async function markPlayed(scoreId: string) {
  await db.scores.update(scoreId, { lastPlayedAt: Date.now() });
}

// ---------------- folders ----------------

export async function createFolder(name: string, parentId: string | null): Promise<Folder> {
  const now = Date.now();
  const folder: Folder = { id: newId(), name: name.trim() || t('New folder'), parentId, createdAt: now, updatedAt: now };
  await db.folders.add(folder);
  return folder;
}

export async function renameFolder(id: string, name: string) {
  if (name.trim()) await db.folders.update(id, { name: name.trim(), updatedAt: Date.now() });
}

/** Moves a folder (with everything in it) under `parentId`; refuses to move it into itself. */
export async function moveFolder(id: string, parentId: string | null) {
  await db.transaction('rw', db.folders, async () => {
    if (!canMoveFolder(folderMap(await db.folders.toArray()), id, parentId)) return;
    await db.folders.update(id, { parentId, updatedAt: Date.now() });
  });
}

/** Deletes a folder. Its scores and subfolders move up to the parent folder; no score is deleted. */
export async function deleteFolder(id: string) {
  await db.transaction('rw', db.folders, db.scores, async () => {
    const folder = await db.folders.get(id);
    if (!folder) return;
    const parentId = folder.parentId ?? null;
    const now = Date.now();
    await db.folders.where('parentId').equals(id).modify({ parentId, updatedAt: now });
    await db.scores.filter((s) => s.folderId === id).modify({ folderId: parentId, updatedAt: now });
    await db.folders.delete(id);
  });
}

export async function moveScoresToFolder(ids: string[], folderId: string | null) {
  await db.scores.where('id').anyOf(ids).modify({ folderId, updatedAt: Date.now() });
}

// ---------------- setlists ----------------

export async function createSetlist(name: string): Promise<Setlist> {
  const now = Date.now();
  const sl: Setlist = { id: newId(), name: name.trim() || t('New setlist'), entries: [], createdAt: now, updatedAt: now };
  await db.setlists.add(sl);
  return sl;
}

export async function saveSetlist(sl: Setlist) {
  await db.setlists.put({ ...sl, updatedAt: Date.now() });
}

export async function duplicateSetlist(id: string): Promise<Setlist | undefined> {
  const sl = await db.setlists.get(id);
  if (!sl) return;
  const now = Date.now();
  const copy: Setlist = {
    ...sl,
    id: newId(),
    name: t('{name} (copy)', { name: sl.name }),
    entries: sl.entries.map((e) => ({ ...e, id: newId() })),
    createdAt: now,
    updatedAt: now,
  };
  await db.setlists.add(copy);
  return copy;
}

export async function deleteSetlist(id: string) {
  await db.setlists.delete(id);
}

export const newEntry = (scoreId: string): SetlistEntry => ({ id: newId(), scoreId });

/** Pure helper: move an item inside an array (used for drag reorder). */
export function moveItem<T>(arr: T[], from: number, to: number): T[] {
  const copy = arr.slice();
  if (from < 0 || from >= copy.length) return copy;
  const [x] = copy.splice(from, 1);
  copy.splice(Math.max(0, Math.min(to, copy.length)), 0, x);
  return copy;
}

// ---------------- layers ----------------

export const LAYER_COLORS = ['#1f5fbf', '#c0392b', '#2e8b57', '#8e44ad', '#d35400', '#222222'];

export async function ensureDefaultLayer(scoreId: string): Promise<Layer[]> {
  const layers = await db.layers.where('scoreId').equals(scoreId).sortBy('order');
  if (layers.length) return layers;
  const layer: Layer = { id: newId(), scoreId, name: t('Default'), visible: true, color: LAYER_COLORS[0], order: 0 };
  await db.layers.add(layer);
  return [layer];
}

export async function addLayer(scoreId: string, name: string): Promise<Layer> {
  const existing = await db.layers.where('scoreId').equals(scoreId).toArray();
  const layer: Layer = {
    id: newId(),
    scoreId,
    name: name.trim() || t('Layer {n}', { n: existing.length + 1 }),
    visible: true,
    color: LAYER_COLORS[existing.length % LAYER_COLORS.length],
    order: existing.length,
  };
  await db.layers.add(layer);
  return layer;
}

export async function deleteLayer(layerId: string) {
  await db.transaction('rw', db.layers, db.annotations, async () => {
    await db.annotations.where('layerId').equals(layerId).delete();
    await db.layers.delete(layerId);
  });
}

// ---------------- annotations ----------------

export async function addAnnotations(anns: Annotation[]) { await db.annotations.bulkPut(anns); }
export async function removeAnnotations(ids: string[]) { await db.annotations.bulkDelete(ids); }

// ---------------- links ----------------

export async function saveLink(link: JumpLink) { await db.links.put(link); }
export async function deleteLink(id: string) { await db.links.delete(id); }
