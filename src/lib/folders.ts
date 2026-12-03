// Pure folder-tree helpers (unit tested). Folders form a tree via parentId; scores point
// at a folder via folderId. A folderId that is missing or points at a deleted folder
// means "library root", so stale references can never hide a score.
import type { Folder, Score } from '../db/types';

const cmp = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true });

export type FolderMap = Map<string, Folder>;

export const folderMap = (folders: Folder[]): FolderMap => new Map(folders.map((f) => [f.id, f]));

/** The folder id a score is effectively in (null = root). */
export function scoreFolder(score: Pick<Score, 'folderId'>, folders: FolderMap): string | null {
  return score.folderId && folders.has(score.folderId) ? score.folderId : null;
}

/** The parent a folder is effectively in (null = root). */
export function parentOf(folder: Folder, folders: FolderMap): string | null {
  return folder.parentId && folders.has(folder.parentId) ? folder.parentId : null;
}

/** Direct subfolders of `parentId` (null = root), sorted by name. */
export function childFolders(folders: FolderMap, parentId: string | null): Folder[] {
  return [...folders.values()].filter((f) => parentOf(f, folders) === parentId).sort((a, b) => cmp(a.name, b.name));
}

/** Folders from the top level down to `id` (empty for root or an unknown id). */
export function folderPath(folders: FolderMap, id: string | null): Folder[] {
  const path: Folder[] = [];
  const seen = new Set<string>();
  let cur = id ? folders.get(id) : undefined;
  while (cur && !seen.has(cur.id)) {
    seen.add(cur.id);
    path.unshift(cur);
    cur = cur.parentId ? folders.get(cur.parentId) : undefined;
  }
  return path;
}

/** `id` plus every folder below it. For null (root), every folder. */
export function subtreeIds(folders: FolderMap, id: string | null): Set<string> {
  if (id === null) return new Set(folders.keys());
  const out = new Set<string>([id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const f of folders.values()) {
      if (!out.has(f.id) && f.parentId && out.has(f.parentId)) { out.add(f.id); grew = true; }
    }
  }
  return out;
}

/** Scores directly in `folderId`, or (recursive) in it and all its subfolders. */
export function scoresIn<S extends Pick<Score, 'folderId'>>(scores: S[], folders: FolderMap, folderId: string | null, recursive = false): S[] {
  if (!recursive) return scores.filter((s) => scoreFolder(s, folders) === folderId);
  if (folderId === null) return scores;
  const ids = subtreeIds(folders, folderId);
  return scores.filter((s) => { const f = scoreFolder(s, folders); return f !== null && ids.has(f); });
}

/** Number of scores in each folder including its subfolders. */
export function folderCounts(scores: Pick<Score, 'folderId'>[], folders: FolderMap): Map<string, number> {
  const counts = new Map<string, number>();
  for (const s of scores) {
    for (const f of folderPath(folders, scoreFolder(s, folders))) counts.set(f.id, (counts.get(f.id) ?? 0) + 1);
  }
  return counts;
}

/** Can folder `id` be moved into `target` (null = root)? Not into itself or below itself. */
export function canMoveFolder(folders: FolderMap, id: string, target: string | null): boolean {
  return target === null || !subtreeIds(folders, id).has(target);
}

/** "A / B / C" for a folder id; empty string for root. */
export const pathLabel = (folders: FolderMap, id: string | null) => folderPath(folders, id).map((f) => f.name).join(' / ');
