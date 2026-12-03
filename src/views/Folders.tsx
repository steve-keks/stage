// Folder dialogs and the breadcrumb used by the library and the setlist picker.
import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo, useState } from 'react';
import { db } from '../db/db';
import { createFolder, deleteFolder, moveFolder, moveScoresToFolder, renameFolder } from '../db/repo';
import type { Folder } from '../db/types';
import { canMoveFolder, childFolders, folderMap, folderPath, type FolderMap } from '../lib/folders';
import { Icon } from '../ui/Icon';
import { Modal, useUi } from '../ui/ui';
import { t, tn } from '../i18n/i18n';

export const useFolders = () => {
  const folders = useLiveQuery(() => db.folders.toArray(), []);
  return useMemo(() => (folders ? folderMap(folders) : undefined), [folders]);
};

/** "Library › A › B" — every crumb but the last is clickable. */
export function Breadcrumb({ folders, current, onOpen, rootLabel }: {
  folders: FolderMap; current: string | null; onOpen: (id: string | null) => void; rootLabel?: string;
}) {
  const path = folderPath(folders, current);
  const crumbs: { id: string | null; name: string }[] = [{ id: null, name: rootLabel ?? t('Library') }, ...path];
  return (
    <nav className="breadcrumb" aria-label={t('Folder path')}>
      {crumbs.map((c, i) => (
        <span key={c.id ?? 'root'} className="crumb">
          {i > 0 && <Icon name="next" size={14} />}
          {i < crumbs.length - 1
            ? <button className="link-btn" onClick={() => onOpen(c.id)}>{c.name}</button>
            : <b aria-current="page">{c.name}</b>}
        </span>
      ))}
    </nav>
  );
}

export function NewFolderModal({ parentId, onClose, onCreated }: {
  parentId: string | null; onClose: () => void; onCreated?: (f: Folder) => void;
}) {
  const [name, setName] = useState('');
  return (
    <Modal title={t('New folder')} onClose={onClose}>
      <form style={{ display: 'grid', gap: 12 }} onSubmit={async (e) => {
        e.preventDefault();
        const f = await createFolder(name, parentId);
        onClose();
        onCreated?.(f);
      }}>
        <input className="input" aria-label={t('Folder name')} placeholder={t('e.g. Christmas, Big band, Choir')}
          value={name} onChange={(e) => setName(e.target.value)} />
        <div className="actions">
          <button type="button" className="btn" onClick={onClose}>{t('Cancel')}</button>
          <button type="submit" className="btn primary" disabled={!name.trim()}>{t('Create folder')}</button>
        </div>
      </form>
    </Modal>
  );
}

/** Rename, move or delete a folder. */
export function FolderModal({ folder, onClose }: { folder: Folder; onClose: () => void }) {
  const { confirm, toast } = useUi();
  const [name, setName] = useState(folder.name);
  const [moving, setMoving] = useState(false);

  const remove = async () => {
    const ok = await confirm({
      title: t('Delete folder “{name}”?', { name: folder.name }),
      message: t('Only the folder is deleted. The scores and subfolders inside it move up one level.'),
      ok: t('Delete folder'), danger: true,
    });
    if (!ok) return;
    await deleteFolder(folder.id);
    toast(t('Deleted folder “{name}”', { name: folder.name }));
    onClose();
  };

  if (moving) {
    return <MoveModal title={t('Move folder “{name}”', { name: folder.name })} start={folder.parentId}
      excludeFolder={folder.id} onClose={onClose}
      onPick={async (target) => { await moveFolder(folder.id, target); onClose(); }} />;
  }

  return (
    <Modal title={t('Folder')} onClose={onClose}>
      <form style={{ display: 'grid', gap: 12 }} onSubmit={async (e) => { e.preventDefault(); await renameFolder(folder.id, name); onClose(); }}>
        <label className="field"><span>{t('Name')}</span>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} required />
        </label>
        <div className="actions">
          <button type="button" className="btn danger" onClick={remove}><Icon name="trash" size={16} />{t('Delete')}</button>
          <button type="button" className="btn" onClick={() => setMoving(true)}><Icon name="folderMove" size={16} />{t('Move…')}</button>
          <span className="spacer" />
          <button type="button" className="btn" onClick={onClose}>{t('Cancel')}</button>
          <button type="submit" className="btn primary">{t('Save')}</button>
        </div>
      </form>
    </Modal>
  );
}

/** Move scores into a folder chosen by browsing the folder tree. */
export function MoveScoresModal({ scoreIds, start, onClose, onDone }: {
  scoreIds: string[]; start: string | null; onClose: () => void; onDone?: () => void;
}) {
  const { toast } = useUi();
  const folders = useFolders();
  return (
    <MoveModal title={tn(scoreIds.length, 'Move {n} score', 'Move {n} scores')} start={start} onClose={onClose}
      onPick={async (target) => {
        await moveScoresToFolder(scoreIds, target);
        const where = target && folders?.get(target)?.name;
        toast(where ? t('Moved to “{name}”', { name: where }) : t('Moved to the library root'));
        onClose();
        onDone?.();
      }} />
  );
}

function MoveModal({ title, start, excludeFolder, onPick, onClose }: {
  title: string; start: string | null; excludeFolder?: string;
  onPick: (target: string | null) => void; onClose: () => void;
}) {
  const folders = useFolders();
  const [cur, setCur] = useState<string | null>(start && folders?.has(start) ? start : null);
  const [creating, setCreating] = useState(false);
  if (!folders) return null;
  const here = cur && folders.has(cur) ? cur : null;
  const children = childFolders(folders, here).filter((f) => f.id !== excludeFolder);
  const allowed = !excludeFolder || canMoveFolder(folders, excludeFolder, here);

  if (creating) return <NewFolderModal parentId={here} onClose={() => setCreating(false)} onCreated={(f) => setCur(f.id)} />;

  return (
    <Modal title={title} onClose={onClose}>
      <Breadcrumb folders={folders} current={here} onOpen={setCur} />
      <div className="folder-browser" role="list" aria-label={t('Folders')}>
        {children.map((f) => (
          <button key={f.id} role="listitem" className="folder-row" onClick={() => setCur(f.id)}>
            <Icon name="folder" /><span className="name">{f.name}</span><Icon name="next" size={16} />
          </button>
        ))}
        {!children.length && <p className="muted small-text" style={{ margin: 4 }}>{t('No subfolders.')}</p>}
      </div>
      <div className="actions">
        <button className="btn" onClick={() => setCreating(true)}><Icon name="folderPlus" size={16} />{t('New folder')}</button>
        <span className="spacer" />
        <button className="btn" onClick={onClose}>{t('Cancel')}</button>
        <button className="btn primary" disabled={!allowed} onClick={() => onPick(here)}>
          {here ? t('Move into “{name}”', { name: folders.get(here)!.name }) : t('Move to library root')}
        </button>
      </div>
    </Modal>
  );
}
