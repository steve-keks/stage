import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { db } from '../db/db';
import { createSetlist, deleteSetlist, duplicateSetlist, saveSetlist } from '../db/repo';
import type { Setlist } from '../db/types';
import { navigate } from '../router';
import { Icon } from '../ui/Icon';
import { Modal, useUi } from '../ui/ui';
import { locale, t, tn } from '../i18n/i18n';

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
      <h1>{t('Setlists')}</h1>
      <form className="card row" style={{ marginBottom: 16 }} onSubmit={(e) => { e.preventDefault(); create(); }}>
        <input className="input" style={{ flex: '1 1 240px' }} placeholder={t('New setlist, e.g. “Spring concert 2027”')}
          aria-label={t('New setlist name')} value={name} onChange={(e) => setName(e.target.value)} />
        <button className="btn primary" type="submit"><Icon name="plus" />{t('Create setlist')}</button>
      </form>

      {setlists && setlists.length === 0 && <div className="empty">{t('No setlists yet. Create one above, then add scores and play it.')}</div>}

      <div className="setlist-grid">
        {setlists?.map((sl) => (
          <div key={sl.id} className="card setlist-card" data-testid="setlist-card">
            <h3>{sl.name}</h3>
            <div className="muted small-text">{tn(sl.entries.length, '{n} piece', '{n} pieces')} · {t('updated {date}', { date: new Date(sl.updatedAt).toLocaleDateString(locale()) })}</div>
            <div className="row" style={{ marginTop: 12 }}>
              <button className="btn primary" disabled={!sl.entries.length} onClick={() => navigate(`/read/setlist/${sl.id}/0`)}><Icon name="play" />{t('Play')}</button>
              <button className="btn" onClick={() => navigate(`/setlist/${sl.id}`)}><Icon name="edit" />{t('Edit')}</button>
              <span className="spacer" />
              <button className="btn icon ghost" title={t('Rename')} aria-label={t('Rename {name}', { name: sl.name })} onClick={() => setRenaming(sl)}><Icon name="text" /></button>
              <button className="btn icon ghost" title={t('Duplicate')} aria-label={t('Duplicate {name}', { name: sl.name })} onClick={() => duplicateSetlist(sl.id)}><Icon name="copy" /></button>
              <button className="btn icon ghost danger" title={t('Delete')} aria-label={t('Delete {name}', { name: sl.name })} onClick={async () => {
                if (await confirm({ title: t('Delete “{title}”?', { title: sl.name }), message: t('The scores stay in your library.'), ok: t('Delete'), danger: true })) deleteSetlist(sl.id);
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
    <Modal title={t('Rename setlist')} onClose={onClose}>
      <form onSubmit={async (e) => { e.preventDefault(); await saveSetlist({ ...setlist, name: name.trim() || setlist.name }); onClose(); }} style={{ display: 'grid', gap: 12 }}>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} aria-label={t('Setlist name')} />
        <div className="actions">
          <button type="button" className="btn" onClick={onClose}>{t('Cancel')}</button>
          <button type="submit" className="btn primary">{t('Save')}</button>
        </div>
      </form>
    </Modal>
  );
}
