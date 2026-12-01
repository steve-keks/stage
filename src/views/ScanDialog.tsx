import { useEffect, useRef, useState } from 'react';
import { useImport } from '../App';
import { newId } from '../db/db';
import { imagesToPdf, processImage, type ScanPage } from '../lib/scan';
import { Icon } from '../ui/Icon';
import { Modal, useUi } from '../ui/ui';
import { locale, t, tn } from '../i18n/i18n';

export function ScanDialog({ onClose }: { onClose: () => void }) {
  const { importFiles } = useImport();
  const { toast } = useUi();
  const videoRef = useRef<HTMLVideoElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [camError, setCamError] = useState<string | null>(null);
  const [pages, setPages] = useState<ScanPage[]>([]);
  const [title, setTitle] = useState(t('Scan {date}', { date: new Date().toLocaleDateString(locale()) }));
  const [enhance, setEnhance] = useState(true);
  const [working, setWorking] = useState(false);
  const urls = useRef(new Map<string, string>());

  useEffect(() => {
    let s: MediaStream | null = null;
    navigator.mediaDevices?.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 2560 }, height: { ideal: 1920 } } })
      .then((ms) => { s = ms; setStream(ms); if (videoRef.current) videoRef.current.srcObject = ms; })
      .catch((e) => setCamError(e?.name === 'NotAllowedError' ? t('Camera access was denied.') : t('No camera available.')));
    const map = urls.current;
    return () => { s?.getTracks().forEach((t) => t.stop()); map.forEach((u) => URL.revokeObjectURL(u)); };
  }, []);

  const url = (p: ScanPage) => {
    let u = urls.current.get(p.id);
    if (!u) { u = URL.createObjectURL(p.image); urls.current.set(p.id, u); }
    return u;
  };

  const capture = async () => {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return;
    const c = document.createElement('canvas');
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    c.getContext('2d')!.drawImage(v, 0, 0);
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', 0.92));
    if (blob) setPages((p) => [...p, { id: newId(), image: blob, rotation: 0 }]);
  };

  const addFiles = (files: FileList | null) => {
    if (!files) return;
    setPages((p) => [...p, ...[...files].filter((f) => f.type.startsWith('image/')).map((f) => ({ id: newId(), image: f as Blob, rotation: 0 as const }))]);
  };

  const rotate = (id: string) => setPages((ps) => ps.map((p) => (p.id === id ? { ...p, rotation: ((p.rotation + 90) % 360) as ScanPage['rotation'] } : p)));
  const move = (i: number, d: number) => setPages((ps) => {
    const a = ps.slice();
    const j = i + d;
    if (j < 0 || j >= a.length) return a;
    [a[i], a[j]] = [a[j], a[i]];
    return a;
  });

  const finish = async () => {
    setWorking(true);
    try {
      const jpegs = [];
      for (const p of pages) jpegs.push(await processImage(p.image, p.rotation, enhance));
      const pdf = await imagesToPdf(jpegs, title);
      stream?.getTracks().forEach((t) => t.stop());
      await importFiles([{ name: `${title}.pdf`, data: pdf }]);
      onClose();
    } catch (e) {
      toast(t('Scan failed: {msg}', { msg: (e as Error).message }), { error: true });
    } finally {
      setWorking(false);
    }
  };

  return (
    <Modal title={t('Scan sheet music')} onClose={onClose} wide>
      {camError ? (
        <div className="card empty" style={{ padding: 24 }}>{camError} {t('You can still add photos from files.')}</div>
      ) : (
        <video ref={videoRef} className="scan-video" autoPlay playsInline muted />
      )}
      <div className="row">
        {!camError && <button className="btn primary" onClick={capture} disabled={!stream}><Icon name="camera" />{t('Capture page')}</button>}
        <button className="btn" onClick={() => fileRef.current?.click()}><Icon name="upload" />{t('Add photos…')}</button>
        <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />
        <label className="row" style={{ gap: 6 }}>
          <input type="checkbox" checked={enhance} onChange={(e) => setEnhance(e.target.checked)} /> {t('Enhance (black & white, contrast)')}
        </label>
      </div>
      {pages.length > 0 && (
        <div className="scan-pages" aria-label={t('Captured pages')}>
          {pages.map((p, i) => (
            <div key={p.id} className="scan-page">
              <img src={url(p)} alt={t('Page {n}', { n: i + 1 })} style={{ transform: `rotate(${p.rotation}deg)` }} />
              <div className="row">
                <button className="btn small icon ghost" aria-label={t('Move left')} onClick={() => move(i, -1)}><Icon name="prev" size={16} /></button>
                <button className="btn small icon ghost" aria-label={t('Rotate')} onClick={() => rotate(p.id)}><Icon name="redo" size={16} /></button>
                <button className="btn small icon ghost" aria-label={t('Remove')} onClick={() => setPages((ps) => ps.filter((x) => x.id !== p.id))}><Icon name="trash" size={16} /></button>
              </div>
            </div>
          ))}
        </div>
      )}
      <label className="field"><span>{t('Title')}</span><input className="input" value={title} onChange={(e) => setTitle(e.target.value)} /></label>
      <div className="actions">
        <button className="btn" onClick={onClose}>{t('Cancel')}</button>
        <button className="btn primary" disabled={!pages.length || working} onClick={finish}>
          {working ? t('Creating PDF…') : tn(pages.length, 'Create PDF ({n} page)', 'Create PDF ({n} pages)')}
        </button>
      </div>
    </Modal>
  );
}
