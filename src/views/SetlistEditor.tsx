import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useRef, useState } from 'react';
import { db } from '../db/db';
import { moveItem, newEntry, saveSetlist } from '../db/repo';
import type { Score, Setlist, SetlistEntry } from '../db/types';
import { childFolders, folderCounts, pathLabel, scoreFolder, scoresIn } from '../lib/folders';
import { filterScores, EMPTY_FILTER, sortScores } from '../lib/search';
import { Breadcrumb, useFolders } from './Folders';
import { navigate } from '../router';
import { Icon } from '../ui/Icon';
import { t, tn } from '../i18n/i18n';

export function SetlistEditor({ id }: { id: string }) {
  const stored = useLiveQuery(() => db.setlists.get(id).then((s) => s ?? null), [id]);
  const scores = useLiveQuery(() => db.scores.toArray(), []);
  const [sl, setSl] = useState<Setlist | null>(null);
  const [query, setQuery] = useState('');
  const folders = useFolders();
  const [browse, setBrowse] = useState<string | null>(null);
  const [drag, setDrag] = useState<{ index: number; dy: number } | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ index: number; startY: number } | null>(null);

  // take the stored setlist once; afterwards local state is the source of truth
  useEffect(() => { if (stored && !sl) setSl(stored); }, [stored, sl]);

  const byId = useMemo(() => new Map((scores ?? []).map((s) => [s.id, s])), [scores]);
  // picker: browse folder by folder; a search covers the open folder and all folders below it
  const folder = browse && folders?.has(browse) ? browse : null;
  const searching = !!query.trim();
  const picker = useMemo(() => {
    if (!folders) return [];
    const scope = scoresIn(scores ?? [], folders, folder, searching);
    return sortScores(searching ? filterScores(scope, { ...EMPTY_FILTER, query }) : scope, 'title');
  }, [scores, folders, folder, query, searching]);
  const subfolders = useMemo(() => (folders && !searching ? childFolders(folders, folder) : []), [folders, folder, searching]);
  const counts = useMemo(() => (folders ? folderCounts(scores ?? [], folders) : new Map<string, number>()), [scores, folders]);
  const hitPath = (s: Score) => {
    if (!searching || !folders) return '';
    const f = scoreFolder(s, folders);
    if (!f || f === folder) return '';
    const full = pathLabel(folders, f);
    return folder ? full.slice(pathLabel(folders, folder).length + 3) : full;
  };

  if (stored === undefined || !scores || !folders) return <main className="page" />;
  if (stored === null) return <main className="page"><p>{t('Setlist not found.')} <a href="#/setlists">{t('Back')}</a></p></main>;
  if (!sl) return <main className="page" />;

  const update = (next: Setlist) => { setSl(next); saveSetlist(next); };
  const setEntries = (entries: SetlistEntry[]) => update({ ...sl, entries });
  const patchEntry = (i: number, patch: Partial<SetlistEntry>) =>
    setEntries(sl.entries.map((e, j) => (j === i ? { ...e, ...patch } : e)));

  // ---- pointer-based drag reorder (works with mouse, touch and pen) ----
  const rowHeight = (i: number) => {
    const el = listRef.current?.children[i] as HTMLElement | undefined;
    return (el?.offsetHeight ?? 60) + 6;
  };
  const onHandleDown = (i: number) => (e: React.PointerEvent) => {
    e.preventDefault();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = { index: i, startY: e.clientY };
    setDrag({ index: i, dy: 0 });
  };
  const onHandleMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    let dy = e.clientY - d.startY;
    let entries = sl.entries;
    if (dy > rowHeight(d.index + 1) / 2 && d.index < entries.length - 1) {
      const h = rowHeight(d.index + 1);
      entries = moveItem(entries, d.index, d.index + 1);
      d.index++; d.startY += h; dy -= h;
      setSl({ ...sl, entries });
    } else if (dy < -rowHeight(d.index - 1) / 2 && d.index > 0) {
      const h = rowHeight(d.index - 1);
      entries = moveItem(entries, d.index, d.index - 1);
      d.index--; d.startY -= h; dy += h;
      setSl({ ...sl, entries });
    }
    setDrag({ index: d.index, dy });
  };
  const onHandleUp = () => {
    if (!dragRef.current) return;
    dragRef.current = null;
    setDrag(null);
    saveSetlist(sl);
  };

  return (
    <main className="page">
      <div className="row" style={{ marginBottom: 12 }}>
        <button className="btn ghost" onClick={() => navigate('/setlists')}><Icon name="back" />{t('Setlists')}</button>
      </div>
      <div className="row" style={{ marginBottom: 16 }}>
        <input className="input" style={{ flex: '1 1 260px', fontSize: '1.3rem', fontWeight: 700 }} aria-label={t('Setlist name')}
          value={sl.name} onChange={(e) => update({ ...sl, name: e.target.value })} />
        <button className="btn primary" disabled={!sl.entries.length} onClick={() => navigate(`/read/setlist/${sl.id}/0`)}><Icon name="play" />{t('Play')}</button>
      </div>

      <div className="editor-cols">
        <section aria-label={t('Running order')}>
          <div className="row" style={{ marginBottom: 8 }}>
            <h2 style={{ margin: 0 }}>{t('Running order')}</h2>
            <span className="spacer" />
            <span className="muted">{tn(sl.entries.length, '{n} piece', '{n} pieces')}</span>
          </div>
          {sl.entries.length === 0 && <div className="card empty">{t('Add scores from the library →')}</div>}
          <div className="entries" ref={listRef}>
            {sl.entries.map((e, i) => (
              <EntryRow key={e.id} index={i} entry={e} score={byId.get(e.scoreId)}
                dragging={drag?.index === i} dy={drag?.index === i ? drag.dy : 0}
                onHandleDown={onHandleDown(i)} onHandleMove={onHandleMove} onHandleUp={onHandleUp}
                onMove={(d) => setEntries(moveItem(sl.entries, i, i + d))}
                onRemove={() => setEntries(sl.entries.filter((_, j) => j !== i))}
                onPatch={(p) => patchEntry(i, p)}
                onPlay={() => navigate(`/read/setlist/${sl.id}/${i}`)} />
            ))}
          </div>
        </section>

        <section aria-label={t('Add from library')}>
          <h2>{t('Add from library')}</h2>
          <input className="input" type="search" placeholder={t('Search…')} aria-label={t('Search library')} value={query}
            onChange={(e) => setQuery(e.target.value)} style={{ marginBottom: 8 }} />
          <div className="row" style={{ marginBottom: 8, flexWrap: 'nowrap' }}>
            <Breadcrumb folders={folders} current={folder} onOpen={(id) => setBrowse(id)} />
            <span className="spacer" />
            {!searching && picker.length > 1 && (
              <button className="btn small" onClick={() => setEntries([...sl.entries, ...picker.map((s) => newEntry(s.id))])}>
                <Icon name="plus" size={16} />{t('Add all {n}', { n: picker.length })}
              </button>
            )}
          </div>
          <div className="picker">
            {subfolders.map((f) => (
              <div key={f.id} className="score-row folder-row" data-testid="picker-folder" role="button" tabIndex={0}
                aria-label={t('Open folder {name}', { name: f.name })}
                onClick={() => setBrowse(f.id)} onKeyDown={(ev) => { if (ev.key === 'Enter') setBrowse(f.id); }}>
                <Icon name="folder" size={22} />
                <div className="info">
                  <div className="t">{f.name}</div>
                  <div className="c">{tn(counts.get(f.id) ?? 0, '{n} score', '{n} scores')}</div>
                </div>
                <Icon name="next" size={18} />
              </div>
            ))}
            {picker.map((s) => {
              const count = sl.entries.filter((e) => e.scoreId === s.id).length;
              return (
                <div key={s.id} className="score-row" onClick={() => setEntries([...sl.entries, newEntry(s.id)])} role="button" tabIndex={0}
                  onKeyDown={(ev) => { if (ev.key === 'Enter') setEntries([...sl.entries, newEntry(s.id)]); }}>
                  <div className="info">
                    <div className="t">{s.title}</div>
                    <div className="c">{[hitPath(s) && `📁 ${hitPath(s)}`, s.composer, count ? t('✓ {n}× in setlist', { n: count }) : ''].filter(Boolean).join(' · ') || ' '}</div>
                  </div>
                  <span className="btn small" aria-hidden><Icon name="plus" size={16} />{t('Add')}</span>
                </div>
              );
            })}
            {!picker.length && !subfolders.length && (
              <div className="empty">{!scores.length ? t('Your library is empty.') : searching ? t('No matches.') : t('This folder is empty.')}</div>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}

function EntryRow({ index, entry, score, dragging, dy, onHandleDown, onHandleMove, onHandleUp, onMove, onRemove, onPatch, onPlay }: {
  index: number; entry: SetlistEntry; score: Score | undefined; dragging: boolean; dy: number;
  onHandleDown: (e: React.PointerEvent) => void; onHandleMove: (e: React.PointerEvent) => void; onHandleUp: () => void;
  onMove: (d: number) => void; onRemove: () => void; onPatch: (p: Partial<SetlistEntry>) => void; onPlay: () => void;
}) {
  const [open, setOpen] = useState(!!(entry.note || entry.startPage));
  return (
    <div className={`entry${dragging ? ' dragging' : ''}`} style={dragging ? { transform: `translateY(${dy}px)` } : undefined} data-testid="setlist-entry">
      <div className="handle" aria-label={t('Drag to reorder')} onPointerDown={onHandleDown} onPointerMove={onHandleMove}
        onPointerUp={onHandleUp} onPointerCancel={onHandleUp}><Icon name="drag" /></div>
      <span className="num">{index + 1}</span>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontWeight: 650, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{score?.title ?? t('(missing score)')}</div>
        <div className="muted small-text">
          {[score?.composer, entry.startPage ? t('starts p. {n}', { n: entry.startPage + 1 }) : '', entry.note].filter(Boolean).join(' · ') || ' '}
        </div>
        {open && (
          <div className="details">
            <label className="row" style={{ gap: 4 }}>
              <span className="small-text muted">{t('Start page')}</span>
              <input className="input" type="number" min={1} max={score?.pageCount ?? 999} style={{ width: 80 }}
                value={(entry.startPage ?? 0) + 1}
                onChange={(e) => onPatch({ startPage: Math.max(0, Math.min((score?.pageCount ?? 1) - 1, (Number(e.target.value) || 1) - 1)) || undefined })} />
            </label>
            <input className="input" style={{ flex: 1, minWidth: 160 }} placeholder={t('Note, e.g. “capo 2”, “skip intro”')}
              value={entry.note ?? ''} onChange={(e) => onPatch({ note: e.target.value || undefined })} aria-label={t('Entry note')} />
          </div>
        )}
      </div>
      <div className="row" style={{ gap: 2, flexWrap: 'nowrap' }}>
        <button className="btn small icon ghost" aria-label={t('Move up')} onClick={() => onMove(-1)}><Icon name="prev" size={16} /></button>
        <button className="btn small icon ghost" aria-label={t('Move down')} onClick={() => onMove(1)}><Icon name="next" size={16} /></button>
        <button className={`btn small icon ghost${open ? ' active' : ''}`} aria-label={t('Start page and note')} onClick={() => setOpen(!open)}><Icon name="more" size={16} /></button>
        <button className="btn small icon ghost" aria-label={t('Play from here')} onClick={onPlay}><Icon name="play" size={16} /></button>
        <button className="btn small icon ghost danger" aria-label={t('Remove from setlist')} onClick={onRemove}><Icon name="close" size={16} /></button>
      </div>
    </div>
  );
}
