import { describe, expect, it } from 'vitest';
import { BACKUP_FORMAT, packBackup, unpackBackup, type BackupContents } from '../../src/lib/backup';

const contents = (): BackupContents => ({
  manifest: {
    format: BACKUP_FORMAT, version: 1, exportedAt: '2026-12-01T00:00:00Z',
    scores: [{
      id: 's1', title: 'Test', composer: '', genre: '', key: '', tags: ['a'], instrument: '', notes: '', pdfBlobId: 'b1',
      pageCount: 2, aspect: 0.7, crop: { all: { top: 0.1, right: 0, bottom: 0, left: 0 }, pages: {} }, createdAt: 1, updatedAt: 1, lastPlayedAt: null,
    }],
    layers: [{ id: 'l1', scoreId: 's1', name: 'Default', visible: true, color: '#000', order: 0 }],
    annotations: [{ id: 'a1', scoreId: 's1', layerId: 'l1', pageIndex: 0, type: 'stamp', createdAt: 1,
      data: { kind: 'stamp', color: '#000', size: 0.03, x: 0.5, y: 0.5, stamp: 'fermata' } }],
    links: [{ id: 'k1', scoreId: 's1', source: { pageIndex: 1, rect: { x: 0.1, y: 0.1, w: 0.1, h: 0.1 } }, target: { pageIndex: 0, y: 0.3 }, label: 'D.S.', auto: false, createdAt: 1 }],
    setlists: [{ id: 'sl', name: 'Gig', entries: [{ id: 'e1', scoreId: 's1', note: 'capo 2', startPage: 1 }], createdAt: 1, updatedAt: 1 }],
    settings: null,
  },
  pdfs: { b1: new Uint8Array([37, 80, 68, 70, 45, 1, 2, 3]) },
  thumbs: { s1: new Uint8Array([255, 216, 255]) },
});

describe('backup', () => {
  it('round-trips everything through a zip', () => {
    const c = contents();
    const back = unpackBackup(packBackup(c));
    expect(back.manifest).toEqual(c.manifest);
    expect([...back.pdfs.b1]).toEqual([...c.pdfs.b1]);
    expect([...back.thumbs.s1]).toEqual([...c.thumbs.s1]);
  });

  it('rejects non-backups and incomplete backups', () => {
    expect(() => unpackBackup(new Uint8Array([1, 2, 3]))).toThrow(/not a Stage backup/);
    const c = contents();
    c.pdfs = {};
    expect(() => unpackBackup(packBackup(c))).toThrow(/incomplete/);
    const newer = contents();
    newer.manifest.version = 99;
    expect(() => unpackBackup(packBackup(newer))).toThrow(/newer version/);
  });
});
