import { describe, expect, it } from 'vitest';
import type { Folder } from '../../src/db/types';
import {
  canMoveFolder, childFolders, folderCounts, folderMap, folderPath, pathLabel, scoreFolder, scoresIn, subtreeIds,
} from '../../src/lib/folders';

const f = (id: string, name: string, parentId: string | null): Folder => ({ id, name, parentId, createdAt: 1, updatedAt: 1 });
// root ─ Choir ─ Christmas
//      └ Band
const folders = folderMap([f('choir', 'Choir', null), f('xmas', 'Christmas', 'choir'), f('band', 'Band', null)]);
const scores = [
  { id: 'a', folderId: undefined },
  { id: 'b', folderId: 'choir' },
  { id: 'c', folderId: 'xmas' },
  { id: 'd', folderId: 'band' },
  { id: 'e', folderId: 'deleted-folder' },
];
const ids = (xs: { id: string }[]) => xs.map((x) => x.id);

describe('folders', () => {
  it('treats missing or deleted folders as the library root', () => {
    expect(scoreFolder({ folderId: undefined }, folders)).toBeNull();
    expect(scoreFolder({ folderId: 'deleted-folder' }, folders)).toBeNull();
    expect(ids(scoresIn(scores, folders, null))).toEqual(['a', 'e']);
  });

  it('lists children sorted by name and builds paths', () => {
    expect(ids(childFolders(folders, null))).toEqual(['band', 'choir']);
    expect(ids(childFolders(folders, 'choir'))).toEqual(['xmas']);
    expect(ids(folderPath(folders, 'xmas'))).toEqual(['choir', 'xmas']);
    expect(pathLabel(folders, 'xmas')).toBe('Choir / Christmas');
    expect(folderPath(folders, null)).toEqual([]);
  });

  it('finds scores directly in a folder or in its whole subtree', () => {
    expect(ids(scoresIn(scores, folders, 'choir'))).toEqual(['b']);
    expect(ids(scoresIn(scores, folders, 'choir', true))).toEqual(['b', 'c']);
    expect(scoresIn(scores, folders, null, true)).toHaveLength(5);
    expect([...subtreeIds(folders, 'choir')].sort()).toEqual(['choir', 'xmas']);
  });

  it('counts scores including subfolders', () => {
    const c = folderCounts(scores, folders);
    expect(c.get('choir')).toBe(2);
    expect(c.get('xmas')).toBe(1);
    expect(c.get('band')).toBe(1);
  });

  it('never moves a folder into itself or below itself', () => {
    expect(canMoveFolder(folders, 'choir', 'xmas')).toBe(false);
    expect(canMoveFolder(folders, 'choir', 'choir')).toBe(false);
    expect(canMoveFolder(folders, 'xmas', 'band')).toBe(true);
    expect(canMoveFolder(folders, 'xmas', null)).toBe(true);
  });
});
