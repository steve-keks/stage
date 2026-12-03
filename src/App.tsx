import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { db } from './db/db';
import { useSettings } from './db/settings';
import { downloadBlob, exportBackup, importBackup } from './lib/backup';
import { desktop } from './lib/desktop';
import { importInbox, importPdfs, type ImportSource } from './lib/import';
import { isNativeApp, shareFile } from './lib/native';
import { navigate, useRoute } from './router';
import { resolveLang, setLang, t, tn, useLang } from './i18n/i18n';
import { Icon } from './ui/Icon';
import { useUi } from './ui/ui';
import { Library } from './views/Library';
import { Reader } from './reader/Reader';
import { Setlists } from './views/Setlists';
import { SetlistEditor } from './views/SetlistEditor';
import { SettingsView } from './views/Settings';
import { ScanDialog } from './views/ScanDialog';
import { Help } from './views/Help';

interface ImportApi {
  pickFiles: () => void;
  importFiles: (sources: ImportSource[]) => Promise<void>;
  openScan: () => void;
  exportLibrary: () => Promise<void>;
  pickBackup: () => void;
  busy: string | null;
}
const ImportCtx = createContext<ImportApi | null>(null);
export const useImport = () => useContext(ImportCtx)!;

export function App() {
  const route = useRoute();
  const settings = useSettings();
  const lang = useLang();
  const { toast, confirm } = useUi();
  const fileRef = useRef<HTMLInputElement>(null);
  const backupRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);

  // language: the setting, or the system language; the desktop menu follows
  useEffect(() => {
    const l = resolveLang(settings.language);
    setLang(l);
    document.documentElement.lang = l;
    desktop?.setLanguage?.(l);
  }, [settings.language]);

  // dark UI whenever night mode is on
  useEffect(() => {
    document.documentElement.classList.toggle('dark', settings.nightMode !== 'off');
  }, [settings.nightMode]);

  // imports land in the library folder currently open (root everywhere else)
  const folderId = (route[0] === 'library' && route[1]) || null;
  const importFiles = useCallback(async (sources: ImportSource[]) => {
    if (!sources.length) return;
    setBusy(t('Importing {d} / {n}…', { d: 0, n: sources.length }));
    try {
      const target = folderId && (await db.folders.get(folderId)) ? folderId : null;
      const res = await importPdfs(sources, { folderId: target }, (d, n) => setBusy(t('Importing {d} / {n}…', { d, n })));
      if (res.imported.length) toast(tn(res.imported.length, 'Imported {n} score', 'Imported {n} scores'));
      for (const f of res.failed) toast(`${f.name}: ${f.reason}`, { error: true, ms: 6000 });
    } finally {
      setBusy(null);
    }
  }, [toast, folderId]);

  const exportLibrary = useCallback(async () => {
    setBusy(t('Creating backup…'));
    try {
      const blob = await exportBackup();
      const name = `Stage-Backup-${new Date().toISOString().slice(0, 10)}.zip`;
      if (isNativeApp) await shareFile(blob, name, t('Save or send backup'));
      else downloadBlob(blob, name);
    } catch (e) {
      toast(t('Backup failed: {msg}', { msg: (e as Error).message }), { error: true });
    } finally {
      setBusy(null);
    }
  }, [toast]);

  const restoreBackup = async (file: File) => {
    const replace = await confirm({
      title: t('Import backup'),
      message: <>
        <p>{t("Merge adds the backup's scores and setlists to your library (items that already exist are updated).")}</p>
        <p>{t('Replace deletes your current library first. This cannot be undone.')}</p>
      </>,
      ok: t('Replace library'), danger: true, cancel: t('Merge instead'),
    });
    setBusy(t('Restoring backup…'));
    try {
      const r = await importBackup(file, replace ? 'replace' : 'merge');
      toast(t('Restored {s} scores and {l} setlists', { s: r.scores, l: r.setlists }));
    } catch (e) {
      toast((e as Error).message, { error: true, ms: 6000 });
    } finally {
      setBusy(null);
    }
  };

  const api: ImportApi = {
    pickFiles: () => fileRef.current?.click(),
    importFiles,
    openScan: () => setScanOpen(true),
    exportLibrary,
    pickBackup: () => backupRef.current?.click(),
    busy,
  };

  // files shared into the PWA (Web Share Target) land in the inbox
  useEffect(() => {
    importInbox().then((r) => {
      if (r?.imported.length) toast(tn(r.imported.length, 'Imported {n} score', 'Imported {n} scores'));
    });
    if (location.search.includes('share')) history.replaceState(null, '', location.pathname + location.hash);
  }, [toast]);

  // desktop menu
  useEffect(() => desktop?.onMenu((action) => {
    if (action === 'import') api.pickFiles();
    else if (action === 'scan') setScanOpen(true);
    else if (action === 'backup-export') exportLibrary();
    else if (action === 'backup-import') backupRef.current?.click();
    else if (action.startsWith('go:')) navigate(action.slice(3));
  }));

  // F1 opens the user manual (browser/PWA; the desktop menu has its own accelerator)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'F1') { e.preventDefault(); navigate('/help'); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // drag & drop anywhere (not in the reader)
  const inReader = route[0] === 'read';
  useEffect(() => {
    if (inReader) return;
    let depth = 0;
    const hasFiles = (e: DragEvent) => [...(e.dataTransfer?.types ?? [])].includes('Files');
    const enter = (e: DragEvent) => { if (hasFiles(e)) { depth++; setDragging(true); } };
    const leave = (e: DragEvent) => { if (hasFiles(e) && --depth <= 0) { depth = 0; setDragging(false); } };
    const over = (e: DragEvent) => { if (hasFiles(e)) e.preventDefault(); };
    const drop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0;
      setDragging(false);
      const files = [...(e.dataTransfer?.files ?? [])];
      const zip = files.find((f) => f.name.toLowerCase().endsWith('.zip'));
      if (zip) { restoreBackup(zip); return; }
      importFiles(files.filter((f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'))
        .map((f) => ({ name: f.name, data: f })));
    };
    window.addEventListener('dragenter', enter);
    window.addEventListener('dragleave', leave);
    window.addEventListener('dragover', over);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragenter', enter);
      window.removeEventListener('dragleave', leave);
      window.removeEventListener('dragover', over);
      window.removeEventListener('drop', drop);
    };
  });

  let content;
  const [view, a, b] = route;
  if (view === 'read' && a === 'score' && b) content = <Reader kind="score" id={b} />;
  else if (view === 'read' && a === 'setlist' && b) content = <Reader kind="setlist" id={b} entry={Number(route[3]) || 0} />;
  else if (view === 'setlists') content = <Setlists />;
  else if (view === 'setlist' && a) content = <SetlistEditor id={a} />;
  else if (view === 'settings') content = <SettingsView />;
  else if (view === 'help') content = <Help />;
  else content = <Library folderId={view === 'library' ? a ?? null : null} />;

  const tab = view === 'setlist' ? 'setlists' : view || 'library';

  return (
    <ImportCtx.Provider value={api}>
      {!inReader && (
        <div className="shell">
          <nav className="topnav" aria-label={t('Main')} data-lang={lang}>
            <div className="brand"><img src="icons/icon-192.png" alt="" /><span>Stage</span></div>
            <a className={`tab${tab === 'library' ? ' active' : ''}`} href="#/library"><Icon name="library" /><span className="label">{t('Library')}</span></a>
            <a className={`tab${tab === 'setlists' ? ' active' : ''}`} href="#/setlists"><Icon name="setlist" /><span className="label">{t('Setlists')}</span></a>
            <span className="spacer" />
            {busy && <span className="muted small-text" role="status">{busy}</span>}
            <a className={`tab${tab === 'help' ? ' active' : ''}`} href="#/help" aria-label={t('Help')} title={t('User manual (F1)')}><Icon name="help" /><span className="label">{t('Help')}</span></a>
            <a className={`tab${tab === 'settings' ? ' active' : ''}`} href="#/settings" aria-label={t('Settings')}><Icon name="settings" /><span className="label">{t('Settings')}</span></a>
          </nav>
          {content}
        </div>
      )}
      {inReader && content}

      <input ref={fileRef} type="file" accept="application/pdf,.pdf" multiple hidden data-testid="pdf-input"
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = '';
          importFiles(files.map((f) => ({ name: f.name, data: f })));
        }} />
      <input ref={backupRef} type="file" accept=".zip,application/zip" hidden data-testid="backup-input"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) restoreBackup(f);
        }} />
      {scanOpen && <ScanDialog onClose={() => setScanOpen(false)} />}
      {dragging && <div className="drop-overlay">{t('Drop PDFs to import')}</div>}
    </ImportCtx.Provider>
  );
}
