import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { db } from '../db/db';
import { bulkUpdateScores, createSetlist, deleteScores, newEntry, saveSetlist, updateScore } from '../db/repo';
import type { Score } from '../db/types';
import { evictScoreDoc } from '../pdf/pdf';
import { collectFacets, parseTags } from '../lib/search';
import { Modal, useUi } from '../ui/ui';

const KEYS = ['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'C#', 'F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb',
  'Am', 'Em', 'Bm', 'F#m', 'C#m', 'G#m', 'Dm', 'Gm', 'Cm', 'Fm', 'Bbm', 'Ebm'];

function Datalists() {
  const scores = useLiveQuery(() => db.scores.toArray(), []) ?? [];
  const f = collectFacets(scores);
  const composers = [...new Set(scores.map((s) => s.composer).filter(Boolean))];
  const instruments = [...new Set(scores.map((s) => s.instrument).filter(Boolean))];
  return (
    <>
      <datalist id="dl-composers">{composers.map((c) => <option key={c} value={c} />)}</datalist>
      <datalist id="dl-genres">{f.genres.map(([g]) => <option key={g} value={g} />)}</datalist>
      <datalist id="dl-keys">{[...new Set([...KEYS, ...f.keys.map(([k]) => k)])].map((k) => <option key={k} value={k} />)}</datalist>
      <datalist id="dl-instruments">{instruments.map((i) => <option key={i} value={i} />)}</datalist>
    </>
  );
}

export function ScoreMetaModal({ score, onClose }: { score: Score; onClose: () => void }) {
  const { confirm } = useUi();
  const [m, setM] = useState({
    title: score.title, composer: score.composer, genre: score.genre, key: score.key,
    instrument: score.instrument, notes: score.notes, tags: score.tags.join(', '),
  });
  const set = (k: keyof typeof m) => (e: { target: { value: string } }) => setM({ ...m, [k]: e.target.value });

  const save = async () => {
    await updateScore(score.id, {
      title: m.title.trim() || score.title, composer: m.composer.trim(), genre: m.genre.trim(), key: m.key.trim(),
      instrument: m.instrument.trim(), notes: m.notes, tags: parseTags(m.tags),
    });
    onClose();
  };

  const remove = async () => {
    const ok = await confirm({
      title: `Delete “${score.title}”?`,
      message: 'The PDF, its annotations and jump links will be deleted and it will be removed from all setlists. This cannot be undone.',
      ok: 'Delete', danger: true,
    });
    if (!ok) return;
    evictScoreDoc(score.id);
    await deleteScores([score.id]);
    onClose();
  };

  return (
    <Modal title="Score details" onClose={onClose}>
      <Datalists />
      <form onSubmit={(e) => { e.preventDefault(); save(); }} style={{ display: 'grid', gap: 12 }}>
        <label className="field"><span>Title</span><input className="input" value={m.title} onChange={set('title')} required /></label>
        <div className="grid-2">
          <label className="field"><span>Composer</span><input className="input" list="dl-composers" value={m.composer} onChange={set('composer')} /></label>
          <label className="field"><span>Genre</span><input className="input" list="dl-genres" value={m.genre} onChange={set('genre')} /></label>
          <label className="field"><span>Key</span><input className="input" list="dl-keys" value={m.key} onChange={set('key')} /></label>
          <label className="field"><span>Instrument</span><input className="input" list="dl-instruments" value={m.instrument} onChange={set('instrument')} /></label>
        </div>
        <label className="field"><span>Tags (comma separated)</span><input className="input" value={m.tags} onChange={set('tags')} placeholder="e.g. march, christmas, gig" /></label>
        <label className="field"><span>Notes</span><textarea className="input" value={m.notes} onChange={set('notes')} /></label>
        <p className="muted small-text" style={{ margin: 0 }}>{score.pageCount} page{score.pageCount > 1 ? 's' : ''} · added {new Date(score.createdAt).toLocaleDateString()}</p>
        <div className="actions">
          <button type="button" className="btn danger" onClick={remove}>Delete</button>
          <span className="spacer" />
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn primary">Save</button>
        </div>
      </form>
    </Modal>
  );
}

export function BulkEditModal({ ids, onClose, onDone }: { ids: string[]; onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState({ composer: '', genre: '', key: '', instrument: '', addTags: '', removeTags: '' });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  const apply = async () => {
    const setPatch: Record<string, string> = {};
    (['composer', 'genre', 'key', 'instrument'] as const).forEach((k) => { if (f[k].trim()) setPatch[k] = f[k].trim(); });
    await bulkUpdateScores(ids, { set: setPatch, addTags: parseTags(f.addTags), removeTags: parseTags(f.removeTags) });
    onClose();
    onDone();
  };

  return (
    <Modal title={`Edit ${ids.length} score${ids.length > 1 ? 's' : ''}`} onClose={onClose}>
      <Datalists />
      <p className="muted" style={{ margin: 0 }}>Only filled-in fields are changed.</p>
      <div className="grid-2">
        <label className="field"><span>Composer</span><input className="input" list="dl-composers" value={f.composer} onChange={set('composer')} /></label>
        <label className="field"><span>Genre</span><input className="input" list="dl-genres" value={f.genre} onChange={set('genre')} /></label>
        <label className="field"><span>Key</span><input className="input" list="dl-keys" value={f.key} onChange={set('key')} /></label>
        <label className="field"><span>Instrument</span><input className="input" list="dl-instruments" value={f.instrument} onChange={set('instrument')} /></label>
        <label className="field"><span>Add tags</span><input className="input" value={f.addTags} onChange={set('addTags')} placeholder="comma separated" /></label>
        <label className="field"><span>Remove tags</span><input className="input" value={f.removeTags} onChange={set('removeTags')} placeholder="comma separated" /></label>
      </div>
      <div className="actions">
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn primary" onClick={apply}>Apply</button>
      </div>
    </Modal>
  );
}

export function AddToSetlistModal({ scoreIds, onClose, onDone }: { scoreIds: string[]; onClose: () => void; onDone?: () => void }) {
  const setlists = useLiveQuery(() => db.setlists.orderBy('updatedAt').reverse().toArray(), []) ?? [];
  const { toast } = useUi();
  const [name, setName] = useState('');

  const add = async (id: string | null) => {
    let sl = id ? await db.setlists.get(id) : await createSetlist(name);
    if (!sl) return;
    sl = { ...sl, entries: [...sl.entries, ...scoreIds.map(newEntry)] };
    await saveSetlist(sl);
    toast(`Added ${scoreIds.length} score(s) to “${sl.name}”`);
    onClose();
    onDone?.();
  };

  return (
    <Modal title="Add to setlist" onClose={onClose}>
      <div className="jump-list" style={{ display: 'grid', gap: 6 }}>
        {setlists.map((sl) => (
          <button key={sl.id} className="btn" style={{ justifyContent: 'space-between' }} onClick={() => add(sl.id)}>
            <span>{sl.name}</span><span className="muted">{sl.entries.length}</span>
          </button>
        ))}
        {!setlists.length && <p className="muted" style={{ margin: 0 }}>No setlists yet.</p>}
      </div>
      <form className="row" onSubmit={(e) => { e.preventDefault(); if (name.trim()) add(null); }}>
        <input className="input" style={{ flex: 1 }} placeholder="New setlist name" value={name} onChange={(e) => setName(e.target.value)} />
        <button className="btn primary" type="submit" disabled={!name.trim()}>Create &amp; add</button>
      </form>
    </Modal>
  );
}
