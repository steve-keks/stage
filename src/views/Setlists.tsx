import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { db } from '../db/db';
import { createSetlist, deleteSetlist, duplicateSetlist, saveSetlist } from '../db/repo';
import type { Setlist } from '../db/types';
import { navigate } from '../router';
import { Icon } from '../ui/Icon';
import { Modal, useUi } from '../ui/ui';

export function Setlists() {
  const setlists = useLiveQuery(() => db.setlists.orderBy('updatedAt').reverse().toArray(), []);
  const { confirm } = useUi();
  const [name, setName] = useState('');
  const [renaming, setRenaming] = useState<Setlist | null>(null);

  const create = async () => {
    const sl = await createSetlist(name);
    setName('');
    navigate(`/setlist/${sl.id}`);
  };

  return (
    <main className="page">
      <h1>Setlists</h1>
      <form className="card row" style={{ marginBottom: 16 }} onSubmit={(e) => { e.preventDefault(); create(); }}>
        <input className="input" style={{ flex: '1 1 240px' }} placeholder="New setlist, e.g. “Spring concert 2027”"
          aria-label="New setlist name" value={name} onChange={(e) => setName(e.target.value)} />
        <button className="btn primary" type="submit"><Icon name="plus" />Create setlist</button>
      </form>

      {setlists && setlists.length === 0 && <div className="empty">No setlists yet. Create one above, then add scores and play it.</div>}

      <div className="setlist-grid">
        {setlists?.map((sl) => (
          <div key={sl.id} className="card setlist-card" data-testid="setlist-card">
            <h3>{sl.name}</h3>
            <div className="muted small-text">{sl.entries.length} piece{sl.entries.length === 1 ? '' : 's'} · updated {new Date(sl.updatedAt).toLocaleDateString()}</div>
            <div className="row" style={{ marginTop: 12 }}>
              <button className="btn primary" disabled={!sl.entries.length} onClick={() => navigate(`/read/setlist/${sl.id}/0`)}><Icon name="play" />Play</button>
              <button className="btn" onClick={() => navigate(`/setlist/${sl.id}`)}><Icon name="edit" />Edit</button>
              <span className="spacer" />
              <button className="btn icon ghost" title="Rename" aria-label={`Rename ${sl.name}`} onClick={() => setRenaming(sl)}><Icon name="text" /></button>
              <button className="btn icon ghost" title="Duplicate" aria-label={`Duplicate ${sl.name}`} onClick={() => duplicateSetlist(sl.id)}><Icon name="copy" /></button>
              <button className="btn icon ghost danger" title="Delete" aria-label={`Delete ${sl.name}`} onClick={async () => {
                if (await confirm({ title: `Delete “${sl.name}”?`, message: 'The scores stay in your library.', ok: 'Delete', danger: true })) deleteSetlist(sl.id);
              }}><Icon name="trash" /></button>
            </div>
          </div>
        ))}
      </div>
      {renaming && <RenameModal setlist={renaming} onClose={() => setRenaming(null)} />}
    </main>
  );
}

function RenameModal({ setlist, onClose }: { setlist: Setlist; onClose: () => void }) {
  const [name, setName] = useState(setlist.name);
  return (
    <Modal title="Rename setlist" onClose={onClose}>
      <form onSubmit={async (e) => { e.preventDefault(); await saveSetlist({ ...setlist, name: name.trim() || setlist.name }); onClose(); }} style={{ display: 'grid', gap: 12 }}>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} aria-label="Setlist name" />
        <div className="actions">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn primary">Save</button>
        </div>
      </form>
    </Modal>
  );
}
