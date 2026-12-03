import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useState } from 'react';
import { useImport } from '../App';
import { db } from '../db/db';
import { deleteScores } from '../db/repo';
import { updateSettings, useSettings } from '../db/settings';
import type { Score } from '../db/types';
import { desktop, type LegacyInfo } from '../lib/desktop';
import { migrateLegacy } from '../lib/legacy';
import { childFolders, folderCounts, pathLabel, scoreFolder, scoresIn } from '../lib/folders';
import { collectFacets, EMPTY_FILTER, filterScores, sortScores, type LibraryFilter } from '../lib/search';
import { navigate } from '../router';
import { Icon } from '../ui/Icon';
import { thumbUrl, useUi } from '../ui/ui';
import { t, tn } from '../i18n/i18n';
import { Breadcrumb, FolderModal, MoveScoresModal, NewFolderModal, useFolders } from './Folders';
import { AddToSetlistModal, BulkEditModal, ScoreMetaModal } from './ScoreModals';
import type { Folder } from '../db/types';

export function Library({ folderId: routeFolder }: { folderId: string | null }) {
  const scores = useLiveQuery(() => db.scores.toArray(), []);
  const folders = useFolders();
  const thumbs = useLiveQuery(async () => new Map((await db.thumbs.toArray()).map((t) => [t.scoreId, t.data])), []);
  const settings = useSettings();
  const { pickFiles, openScan, busy } = useImport();
  const { confirm, toast } = useUi();
  const [filter, setFilter] = useState<LibraryFilter>(EMPTY_FILTER);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<Score | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [addToSetlist, setAddToSetlist] = useState<string[] | null>(null);
  const [legacy, setLegacy] = useState<LegacyInfo | null>(null);
  const [migrating, setMigrating] = useState<string | null>(null);
  const [newFolder, setNewFolder] = useState(false);
  const [editingFolder, setEditingFolder] = useState<Folder | null>(null);
  const [moving, setMoving] = useState<string[] | null>(null);

  useEffect(() => { desktop?.legacyInfo().then(setLegacy).catch(() => {}); }, []);

  // an unknown folder id (deleted folder, stale link) shows the root
  const folderId = routeFolder && folders?.has(routeFolder) ? routeFolder : null;
  const openFolder = (id: string | null) => navigate(id ? `/library/${id}` : '/library');
  // searching/filtering covers this folder and everything below it; browsing shows this folder only
  const filtering = !!(filter.query.trim() || filter.tags.length || filter.genre || filter.key);
  const inScope = useMemo(
    () => (folders ? scoresIn(scores ?? [], folders, folderId, true) : []),
    [scores, folders, folderId],
  );
  const subfolders = useMemo(() => (folders ? childFolders(folders, folderId) : []), [folders, folderId]);
  const counts = useMemo(() => (folders ? folderCounts(scores ?? [], folders) : new Map<string, number>()), [scores, folders]);
  const facets = useMemo(() => collectFacets(inScope), [inScope]);
  const shown = useMemo(
    () => sortScores(filtering ? filterScores(inScope, filter) : scoresIn(inScope, folders ?? new Map(), folderId), settings.librarySort),
    [inScope, folders, folderId, filter, filtering, settings.librarySort],
  );
  // for search hits: the folder they live in, relative to the folder being searched
  const hitPath = (s: Score) => {
    if (!filtering || !folders) return '';
    const f = scoreFolder(s, folders);
    if (!f || f === folderId) return '';
    const full = pathLabel(folders, f);
    return folderId ? full.slice(pathLabel(folders, folderId).length + 3) : full;
  };

  // leaving a folder ends the selection
  useEffect(() => { setSelecting(false); setSelected(new Set()); }, [folderId]);

  const toggleSel = (id: string) => setSelected((s) => {
    const n = new Set(s);
    if (n.has(id)) n.delete(id); else n.add(id);
    return n;
  });
  const endSelect = () => { setSelecting(false); setSelected(new Set()); };

  const open = (s: Score) => (selecting ? toggleSel(s.id) : navigate(`/read/score/${s.id}`));

  const removeSelected = async () => {
    const ids = [...selected];
    const ok = await confirm({
      title: tn(ids.length, 'Delete {n} score?', 'Delete {n} scores?'),
      message: t('The PDFs, their annotations and jump links will be deleted and removed from all setlists. This cannot be undone.'),
      ok: t('Delete'), danger: true,
    });
    if (!ok) return;
    await deleteScores(ids);
    toast(tn(ids.length, 'Deleted {n} score', 'Deleted {n} scores'));
    endSelect();
  };

  const runMigration = async () => {
    setMigrating(t('Importing…'));
    try {
      const r = await migrateLegacy((d, total) => setMigrating(t('Importing {d} / {n}…', { d, n: total })));
      if (r) toast(t('Imported {s} scores and {l} setlists from Notenapp', { s: r.scores, l: r.setlists }));
      setLegacy(null);
    } catch (e) {
      toast(t('Import failed: {msg}', { msg: (e as Error).message }), { error: true });
    } finally {
      setMigrating(null);
    }
  };

  const chip = (label: string, count: number, on: boolean, onClick: () => void) => (
    <button key={label} className={`chip${on ? ' on' : ''}`} aria-pressed={on} onClick={onClick}>
      {label} <span className="count">{count}</span>
    </button>
  );

  if (!scores || !folders) return <main className="page" />;

  return (
    <main className="page">
      <div className="row" style={{ marginBottom: 8 }}>
        <h1 style={{ margin: 0 }}>{t('Library')}</h1>
        <span className="muted">{tn(scores.length, '{n} score', '{n} scores')}</span>
        <span className="spacer" />
        <button className="btn" onClick={() => setNewFolder(true)}><Icon name="folderPlus" />{t('New folder')}</button>
        <button className="btn" onClick={openScan}><Icon name="camera" />{t('Scan')}</button>
        <button className="btn primary" onClick={pickFiles} disabled={!!busy}><Icon name="upload" />{t('Import PDFs')}</button>
      </div>

      {legacy && legacy.pieces > 0 && (
        <div className="banner">
          <span>{t('Found your old Notenapp library: {p} pieces, {c} concerts.', { p: legacy.pieces, c: legacy.concerts })}</span>
          <span className="spacer" />
          <button className="btn primary" disabled={!!migrating} onClick={runMigration}>{migrating ?? t('Import into Stage')}</button>
          <button className="btn ghost" disabled={!!migrating} onClick={async () => { await desktop?.legacyDone(); setLegacy(null); }}>{t('Dismiss')}</button>
        </div>
      )}

      {scores.length === 0 && folders.size === 0 ? (
        <div className="card empty">
          <p style={{ fontSize: '1.15rem', margin: '0 0 8px' }}><b>{t('Your library is empty')}</b></p>
          <p>{t('Drop PDF files anywhere on this page, use Import PDFs, or scan paper sheets with the camera.')}</p>
          <div className="row" style={{ justifyContent: 'center' }}>
            <button className="btn primary" onClick={pickFiles}><Icon name="upload" />{t('Import PDFs')}</button>
          </div>
        </div>
      ) : (
        <>
          <div className="toolbar">
            <label className="search">
              <Icon name="search" />
              <span className="sr-only">{t('Search')}</span>
              <input className="input" type="search" placeholder={t('Search title, composer, tags, key…')} value={filter.query}
                onChange={(e) => setFilter({ ...filter, query: e.target.value })} />
            </label>
            <select className="input" style={{ width: 'auto' }} aria-label={t('Sort by')} value={settings.librarySort}
              onChange={(e) => updateSettings({ librarySort: e.target.value as any })}>
              <option value="title">{t('Title')}</option>
              <option value="composer">{t('Composer')}</option>
              <option value="lastPlayed">{t('Recently played')}</option>
              <option value="added">{t('Recently added')}</option>
            </select>
            <div className="segmented" role="radiogroup" aria-label={t('View')}>
              <button role="radio" aria-checked={settings.libraryView === 'grid'} className={settings.libraryView === 'grid' ? 'on' : ''}
                onClick={() => updateSettings({ libraryView: 'grid' })} title={t('Grid')}><Icon name="grid" /></button>
              <button role="radio" aria-checked={settings.libraryView === 'list'} className={settings.libraryView === 'list' ? 'on' : ''}
                onClick={() => updateSettings({ libraryView: 'list' })} title={t('List')}><Icon name="list" /></button>
            </div>
            <button className={`btn${selecting ? ' active' : ''}`} onClick={() => (selecting ? endSelect() : setSelecting(true))}>
              <Icon name="select" />{selecting ? t('Done') : t('Select')}
            </button>
          </div>

          {(facets.tags.length > 0 || facets.genres.length > 0 || facets.keys.length > 0) && (
            <div className="chips">
              {facets.tags.length > 0 && <span className="chip-label">{t('Tags')}</span>}
              {facets.tags.map(([t, n]) => chip(t, n, filter.tags.includes(t), () => setFilter({
                ...filter, tags: filter.tags.includes(t) ? filter.tags.filter((x) => x !== t) : [...filter.tags, t],
              })))}
              {facets.genres.length > 0 && <span className="chip-label">{t('Genre')}</span>}
              {facets.genres.map(([g, n]) => chip(g, n, filter.genre === g, () => setFilter({ ...filter, genre: filter.genre === g ? null : g })))}
              {facets.keys.length > 0 && <span className="chip-label">{t('Key')}</span>}
              {facets.keys.map(([k, n]) => chip(k, n, filter.key === k, () => setFilter({ ...filter, key: filter.key === k ? null : k })))}
              {(filter.tags.length > 0 || filter.genre || filter.key) && (
                <button className="chip" onClick={() => setFilter({ ...EMPTY_FILTER, query: filter.query })}><Icon name="close" size={14} />{t('Clear')}</button>
              )}
            </div>
          )}

          {(folderId || folders.size > 0) && (
            <Breadcrumb folders={folders} current={folderId} onOpen={openFolder} />
          )}

          {!filtering && subfolders.length > 0 && (
            <div className="folder-grid" role="group" aria-label={t('Folders')}>
              {subfolders.map((f) => (
                <div key={f.id} className="folder-tile" data-testid="folder-tile" role="button" tabIndex={0}
                  aria-label={t('Open folder {name}', { name: f.name })}
                  onClick={() => openFolder(f.id)} onKeyDown={(e) => { if (e.key === 'Enter') openFolder(f.id); }}>
                  <Icon name="folder" size={26} />
                  <div className="info">
                    <div className="t">{f.name}</div>
                    <div className="c">{tn(counts.get(f.id) ?? 0, '{n} score', '{n} scores')}</div>
                  </div>
                  <button className="btn small icon ghost" aria-label={t('Folder options for {name}', { name: f.name })}
                    onClick={(e) => { e.stopPropagation(); setEditingFolder(f); }}><Icon name="edit" size={16} /></button>
                </div>
              ))}
            </div>
          )}

          {filtering && shown.length === 0 && <div className="empty">{t('No scores match.')}</div>}
          {!filtering && shown.length === 0 && !subfolders.length && folderId && (
            <div className="empty">{t('This folder is empty. Import PDFs while it is open, or select scores elsewhere and use Move to folder.')}</div>
          )}

          {settings.libraryView === 'grid' ? (
            <div className="score-grid">
              {shown.map((s) => (
                <div key={s.id} className={`score-card${selected.has(s.id) ? ' selected' : ''}`} data-testid="score-card"
                  role="button" tabIndex={0} aria-label={s.composer ? t('{title} by {composer}', { title: s.title, composer: s.composer }) : s.title}
                  onClick={() => open(s)} onKeyDown={(e) => { if (e.key === 'Enter') open(s); }}>
                  <div className="thumb">
                    {thumbs?.get(s.id) ? <img src={thumbUrl(s.id, thumbs.get(s.id))} alt="" loading="lazy" /> : <Icon name="library" size={40} />}
                  </div>
                  {selecting && <div className="check">{selected.has(s.id) && <Icon name="check" size={16} />}</div>}
                  {!selecting && (
                    <div className="card-actions">
                      <button className="btn small icon" aria-label={t('Edit details of {title}', { title: s.title })}
                        onClick={(e) => { e.stopPropagation(); setEditing(s); }}><Icon name="edit" size={16} /></button>
                    </div>
                  )}
                  <div>
                    <div className="t">{s.title}</div>
                    <div className="c">{[hitPath(s) && `📁 ${hitPath(s)}`, s.composer, s.key].filter(Boolean).join(' · ') || ' '}</div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="score-list">
              {shown.map((s) => (
                <div key={s.id} className={`score-row${selected.has(s.id) ? ' selected' : ''}`} data-testid="score-card"
                  role="button" tabIndex={0} onClick={() => open(s)} onKeyDown={(e) => { if (e.key === 'Enter') open(s); }}>
                  {selecting && <input type="checkbox" checked={selected.has(s.id)} readOnly aria-label={t('Select {title}', { title: s.title })} />}
                  <div className="mini">{thumbs?.get(s.id) && <img src={thumbUrl(s.id, thumbs.get(s.id))} alt="" loading="lazy" />}</div>
                  <div className="info">
                    <div className="t">{s.title}</div>
                    <div className="c">{[hitPath(s) && `📁 ${hitPath(s)}`, s.composer, s.genre, s.key, s.instrument, t('{n} p.', { n: s.pageCount })].filter(Boolean).join(' · ')}</div>
                    <div>{s.tags.map((t) => <span key={t} className="tag">{t}</span>)}</div>
                  </div>
                  {!selecting && (
                    <button className="btn small icon ghost" aria-label={t('Edit details of {title}', { title: s.title })}
                      onClick={(e) => { e.stopPropagation(); setEditing(s); }}><Icon name="edit" size={16} /></button>
                  )}
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {selecting && (
        <div className="bulkbar" role="toolbar" aria-label={t('Selection')}>
          <b>{t('{n} selected', { n: selected.size })}</b>
          <button className="btn small" onClick={() => setSelected(new Set(shown.map((s) => s.id)))}>{t('All')}</button>
          <button className="btn small" disabled={!selected.size} onClick={() => setBulkOpen(true)}><Icon name="edit" size={16} />{t('Edit')}</button>
          <button className="btn small" disabled={!selected.size} onClick={() => setMoving([...selected])}><Icon name="folderMove" size={16} />{t('Move to folder')}</button>
          <button className="btn small" disabled={!selected.size} onClick={() => setAddToSetlist([...selected])}><Icon name="setlist" size={16} />{t('Add to setlist')}</button>
          <button className="btn small danger" disabled={!selected.size} onClick={removeSelected}><Icon name="trash" size={16} />{t('Delete')}</button>
          <button className="btn small ghost" onClick={endSelect}>{t('Cancel')}</button>
        </div>
      )}

      {editing && <ScoreMetaModal score={editing} onClose={() => setEditing(null)} />}
      {bulkOpen && <BulkEditModal ids={[...selected]} onClose={() => setBulkOpen(false)} onDone={endSelect} />}
      {newFolder && <NewFolderModal parentId={folderId} onClose={() => setNewFolder(false)} />}
      {editingFolder && <FolderModal folder={editingFolder} onClose={() => setEditingFolder(null)} />}
      {moving && <MoveScoresModal scoreIds={moving} start={folderId} onClose={() => setMoving(null)} onDone={endSelect} />}
      {addToSetlist && <AddToSetlistModal scoreIds={addToSetlist} onClose={() => setAddToSetlist(null)} onDone={endSelect} />}
    </main>
  );
}
