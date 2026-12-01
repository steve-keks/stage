import { t } from '../i18n/i18n';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

// ---------------- Modal ----------------
export function Modal({ title, onClose, children, wide, labelledBy }: {
  title: string; onClose: () => void; children: ReactNode; wide?: boolean; labelledBy?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const first = ref.current?.querySelector<HTMLElement>('input, select, textarea, button:not([data-close])');
    first?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    window.addEventListener('keydown', onKey, true);
    return () => { window.removeEventListener('keydown', onKey, true); prev?.focus?.(); };
  }, [onClose]);
  const id = labelledBy ?? 'modal-title';
  return (
    <div className="modal-backdrop" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={ref} className={`modal${wide ? ' wide' : ''}`} role="dialog" aria-modal="true" aria-labelledby={id}>
        <h2 id={id}>{title}</h2>
        {children}
      </div>
    </div>
  );
}

// ---------------- Confirm ----------------
interface ConfirmOpts { title: string; message: ReactNode; ok?: string; danger?: boolean; cancel?: string | null }
type ConfirmFn = (o: ConfirmOpts) => Promise<boolean>;

// ---------------- Toasts ----------------
interface Toast { id: number; text: string; error?: boolean }
type ToastFn = (text: string, opts?: { error?: boolean; ms?: number }) => void;

const UiCtx = createContext<{ toast: ToastFn; confirm: ConfirmFn } | null>(null);

export function UiProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [pending, setPending] = useState<(ConfirmOpts & { resolve: (v: boolean) => void }) | null>(null);

  const toast = useCallback<ToastFn>((text, opts) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, text, error: opts?.error }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), opts?.ms ?? 3500);
  }, []);

  const confirm = useCallback<ConfirmFn>((o) => new Promise((resolve) => setPending({ ...o, resolve })), []);
  const close = (v: boolean) => { pending?.resolve(v); setPending(null); };

  return (
    <UiCtx.Provider value={{ toast, confirm }}>
      {children}
      {pending && (
        <Modal title={pending.title} onClose={() => close(false)}>
          <div>{pending.message}</div>
          <div className="actions">
            {pending.cancel !== null && <button className="btn" data-close onClick={() => close(false)}>{pending.cancel ?? t('Cancel')}</button>}
            <button className={`btn primary${pending.danger ? ' danger' : ''}`} onClick={() => close(true)}>{pending.ok ?? t('OK')}</button>
          </div>
        </Modal>
      )}
      <div className="toast-stack" role="status" aria-live="polite">
        {toasts.map((t) => <div key={t.id} className={`toast${t.error ? ' error' : ''}`}>{t.text}</div>)}
      </div>
    </UiCtx.Provider>
  );
}

export function useUi() {
  const ctx = useContext(UiCtx);
  if (!ctx) throw new Error('UiProvider missing');
  return ctx;
}

// ---------------- Switch ----------------
export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  // optimistic: flip immediately, the stored setting catches up a moment later
  const [value, setValue] = useState(checked);
  useEffect(() => setValue(checked), [checked]);
  return (
    <label className="switch">
      <input type="checkbox" role="switch" aria-label={label} checked={value}
        onChange={(e) => { setValue(e.target.checked); onChange(e.target.checked); }} />
      <span />
    </label>
  );
}

export function Segmented<T extends string>({ value, options, onChange, label }: {
  value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string;
}) {
  const [cur, setCur] = useState(value);
  useEffect(() => setCur(value), [value]);
  return (
    <div className="segmented" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} role="radio" aria-checked={cur === o.value} className={cur === o.value ? 'on' : ''}
          onClick={() => { setCur(o.value); onChange(o.value); }}>{o.label}</button>
      ))}
    </div>
  );
}

// ---------------- thumbnails ----------------
const thumbUrls = new Map<string, string>();
export function thumbUrl(scoreId: string, blob: Blob | undefined) {
  if (!blob) return undefined;
  let u = thumbUrls.get(scoreId);
  if (!u) { u = URL.createObjectURL(blob); thumbUrls.set(scoreId, u); }
  return u;
}
