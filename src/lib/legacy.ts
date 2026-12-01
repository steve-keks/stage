// One-time migration of the old Notenapp library (Electron only).
import { db, newId } from '../db/db';
import type { Setlist } from '../db/types';
import { desktop } from './desktop';
import { importPdfs } from './import';

export async function migrateLegacy(onProgress?: (done: number, total: number) => void) {
  if (!desktop) return null;
  const lib = await desktop.legacyLoad();
  if (!lib) return null;
  const idMap = new Map<string, string>();
  let done = 0;
  for (const piece of lib.pieces) {
    const res = await importPdfs(
      [{ name: piece.originalName || `${piece.title}.pdf`, data: new Blob([piece.pdf], { type: 'application/pdf' }) }],
      { title: piece.title, composer: piece.composer },
    );
    if (res.imported[0]) idMap.set(piece.id, res.imported[0].id);
    onProgress?.(++done, lib.pieces.length);
  }
  const now = Date.now();
  const setlists: Setlist[] = lib.concerts.map((c) => ({
    id: newId(),
    name: c.date ? `${c.name} (${c.date})` : c.name,
    entries: c.pieceIds.filter((id) => idMap.has(id)).map((id) => ({ id: newId(), scoreId: idMap.get(id)! })),
    createdAt: now,
    updatedAt: now,
  }));
  await db.setlists.bulkAdd(setlists);
  await desktop.legacyDone();
  return { scores: idMap.size, setlists: setlists.length };
}
