import Dexie, { type EntityTable } from 'dexie';
import type {
  Annotation, Folder, InboxItem, JumpLink, Layer, Score, Settings, Setlist, StoredBlob, Thumbnail,
} from './types';

export class StageDB extends Dexie {
  scores!: EntityTable<Score, 'id'>;
  blobs!: EntityTable<StoredBlob, 'id'>;
  thumbs!: EntityTable<Thumbnail, 'scoreId'>;
  layers!: EntityTable<Layer, 'id'>;
  annotations!: EntityTable<Annotation, 'id'>;
  links!: EntityTable<JumpLink, 'id'>;
  setlists!: EntityTable<Setlist, 'id'>;
  settings!: EntityTable<Settings, 'id'>;
  inbox!: EntityTable<InboxItem, 'id'>;
  folders!: EntityTable<Folder, 'id'>;

  constructor(name = 'stage') {
    super(name);
    this.version(1).stores({
      scores: 'id, title, composer, genre, key, *tags, createdAt, lastPlayedAt',
      blobs: 'id',
      thumbs: 'scoreId',
      layers: 'id, scoreId',
      annotations: 'id, scoreId, layerId, [scoreId+pageIndex]',
      links: 'id, scoreId',
      setlists: 'id, name, updatedAt',
      settings: 'id',
      inbox: 'id',
    });
    // v2: folders. Scores without folderId stay at the library root, so no data migration is needed.
    this.version(2).stores({
      folders: 'id, parentId, name',
    });
  }
}

export const db = new StageDB();

export const newId = () =>
  (globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`);
