import { useEffect, useState } from 'react';
import { useImport } from '../App';
import { DEFAULT_SETTINGS, updateSettings, useSettings } from '../db/settings';
import type { FaceGestureKind, Settings } from '../db/types';
import { t } from '../i18n/i18n';
import { isNativeApp } from '../lib/native';
import { desktop } from '../lib/desktop';
import type { FaceSample } from '../lib/gesture';
import { assignKey, keyLabel, removeKey, RESERVED_KEYS, type TurnAction } from '../lib/keys';
import { useFaceGesture } from '../reader/hooks';
import { Icon } from '../ui/Icon';
import { Segmented, Switch } from '../ui/ui';

function Row({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="setting">
      <div className="what"><b>{title}</b>{hint && <small>{hint}</small>}</div>
      {children}
    </div>
  );
}

export function SettingsView() {
  const s = useSettings();
  const { exportLibrary, pickBackup, busy } = useImport();
  const [storage, setStorage] = useState<string | null>(null);

  useEffect(() => {
    navigator.storage?.estimate?.().then((e) => {
      if (e.usage != null) setStorage(t('{mb} MB used', { mb: (e.usage / 1024 / 1024).toFixed(1) }));
    }).catch(() => {});
  }, []);

  return (
    <main className="page">
      <h1>{t('Settings')}</h1>
      <div className="settings">
        <section className="card" aria-labelledby="h-language">
          <h2 id="h-language">{t('Language')}</h2>
          <Row title={t('Language')} hint={t('Automatic uses the language of your system.')}>
            <Segmented label={t('Language')} value={s.language}
              options={[{ value: 'auto', label: t('Automatic') }, { value: 'de', label: 'Deutsch' }, { value: 'en', label: 'English' }]}
              onChange={(v) => updateSettings({ language: v })} />
          </Row>
        </section>

        <PedalSettings map={s.pedalKeyMap} />

        <section className="card" aria-labelledby="h-gestures">
          <h2 id="h-gestures">{t('Touch & gestures')}</h2>
          <Row title={t('Tap zones')} hint={t('Tap the left third to go back, the right third to go forward. The center always shows the controls.')}>
            <Switch label={t('Tap zones')} checked={s.tapZones} onChange={(v) => updateSettings({ tapZones: v })} />
          </Row>
          <Row title={t('Swipe to turn')} hint={t('Swipe left/right to turn pages.')}>
            <Switch label={t('Swipe to turn')} checked={s.swipe} onChange={(v) => updateSettings({ swipe: v })} />
          </Row>
          <Row title={t('Stylus-only drawing')} hint={t('When annotating: the pen draws, fingers turn pages. Auto switches on as soon as a pen is used.')}>
            <Segmented label={t('Stylus-only drawing')} value={s.stylusOnly}
              options={[{ value: 'auto', label: t('Auto') }, { value: 'on', label: t('On') }, { value: 'off', label: t('Off') }]}
              onChange={(v) => updateSettings({ stylusOnly: v })} />
          </Row>
        </section>

        <section className="card" aria-labelledby="h-display">
          <h2 id="h-display">{t('Display')}</h2>
          <Row title={t('Layout')}>
            <Segmented label={t('Layout')} value={s.displayMode}
              options={[{ value: 'single', label: t('Single page') }, { value: 'spread', label: t('Two pages') }, { value: 'scroll', label: t('Scroll') }]}
              onChange={(v) => updateSettings({ displayMode: v })} />
          </Row>
          <Row title={t('Half-page turns')} hint={t('Single page layout: replaces the top half first, so you always see the next system before losing the current one.')}>
            <Switch label={t('Half-page turns')} checked={s.halfPageTurn} onChange={(v) => updateSettings({ halfPageTurn: v })} />
          </Row>
          <Row title={t('Night mode')} hint={t('Dark interface plus inverted or sepia sheet music.')}>
            <Segmented label={t('Night mode')} value={s.nightMode}
              options={[{ value: 'off', label: t('Off') }, { value: 'invert', label: t('Inverted') }, { value: 'sepia', label: t('Sepia') }]}
              onChange={(v) => updateSettings({ nightMode: v })} />
          </Row>
          <Row title={t('Brightness')} hint={t('Dims the reader, e.g. on a dark stage.')}>
            <input type="range" min={0.3} max={1} step={0.05} value={s.brightness} aria-label={t('Brightness')}
              onChange={(e) => updateSettings({ brightness: Number(e.target.value) })} />
          </Row>
          <Row title={t('Keep screen awake')} hint={t('While a score is open.')}>
            <Switch label={t('Keep screen awake')} checked={s.keepAwake} onChange={(v) => updateSettings({ keepAwake: v })} />
          </Row>
          <Row title={t('Full screen when reading')}>
            <Switch label={t('Full screen when reading')} checked={s.autoFullscreen} onChange={(v) => updateSettings({ autoFullscreen: v })} />
          </Row>
          <Row title={t('Show jump link hotspots')} hint={t('Faint boxes marking tappable repeat/coda links.')}>
            <Switch label={t('Show jump link hotspots')} checked={s.showLinkHotspots} onChange={(v) => updateSettings({ showLinkHotspots: v })} />
          </Row>
        </section>

        <FaceSettings fg={s.faceGesture} />

        <section className="card" aria-labelledby="h-backup">
          <h2 id="h-backup">{t('Library backup')}</h2>
          <p className="muted" style={{ marginTop: 0 }}>
            {t('One .zip file with all PDFs, details, setlists, annotations and jump links.')} {storage}
          </p>
          <div className="row">
            <button className="btn primary" disabled={!!busy} onClick={exportLibrary}><Icon name="download" />{t('Export backup')}</button>
            <button className="btn" disabled={!!busy} onClick={pickBackup}><Icon name="upload" />{t('Import backup…')}</button>
            {busy && <span className="muted">{busy}</span>}
          </div>
        </section>

        <section className="card">
          <h2>{t('About')}</h2>
          <p className="muted" style={{ margin: 0 }}>
            Stage {__APP_VERSION__} · {desktop ? t('Windows desktop app') : isNativeApp ? t('Android app') : t('web app')} · {t('everything is stored on this device; nothing is uploaded.')}
          </p>
          <div className="row" style={{ marginTop: 12 }}>
            <button className="btn" onClick={() => updateSettings({ ...DEFAULT_SETTINGS, language: s.language, librarySort: s.librarySort, libraryView: s.libraryView })}>
              {t('Reset settings to defaults')}
            </button>
          </div>
        </section>
      </div>
    </main>
  );
}

// ---------------- pedal / key mapping ----------------
function PedalSettings({ map }: { map: Settings['pedalKeyMap'] }) {
  const [learning, setLearning] = useState<TurnAction | null>(null);
  const [lastKey, setLastKey] = useState<string | null>(null);

  useEffect(() => {
    if (!learning) return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Escape') { setLearning(null); return; }
      if (RESERVED_KEYS.has(e.key)) return;
      updateSettings({ pedalKeyMap: assignKey(map, learning, e.key) });
      setLastKey(e.key);
      setLearning(null);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [learning, map]);

  const keys = (action: TurnAction) => (
    <div className="row" style={{ gap: 6 }}>
      {map[action].map((k) => (
        <span key={k} className="keycap">{keyLabel(k)}
          <button aria-label={t('Remove {key}', { key: keyLabel(k) })} onClick={() => updateSettings({ pedalKeyMap: removeKey(map, action, k) })}>×</button>
        </span>
      ))}
      <button className="btn small" onClick={() => setLearning(action)}><Icon name="keyboard" size={16} />{t('Learn')}</button>
    </div>
  );

  return (
    <section className="card" aria-labelledby="h-pedal">
      <h2 id="h-pedal">{t('Page-turner pedal & keys')}</h2>
      <p className="muted" style={{ marginTop: 0 }}>{t('Bluetooth pedals send key presses. Press “Learn” and then your pedal to map it.')}</p>
      {learning && (
        <div className="learn" role="status" aria-live="assertive">
          {learning === 'next' ? t('Press your pedal (or any key) for next page now…') : t('Press your pedal (or any key) for previous page now…')}{' '}
          <small className="muted">{t('(Esc to cancel)')}</small>
        </div>
      )}
      {!learning && lastKey && <p className="small-text" role="status">{t('Learned:')} <b>{keyLabel(lastKey)}</b></p>}
      <Row title={t('Next page')}>{keys('next')}</Row>
      <Row title={t('Previous page')}>{keys('prev')}</Row>
      <div className="row"><button className="btn small ghost" onClick={() => updateSettings({ pedalKeyMap: DEFAULT_SETTINGS.pedalKeyMap })}>{t('Restore default keys')}</button></div>
    </section>
  );
}

// ---------------- face gestures ----------------
const STATUS: Record<string, string> = {
  off: 'off', starting: 'starting…', calibrating: 'calibrating…', on: 'active', error: 'error',
};

function FaceSettings({ fg }: { fg: Settings['faceGesture'] }) {
  const [testing, setTesting] = useState(false);
  const [sample, setSample] = useState<FaceSample | null>(null);
  const [events, setEvents] = useState<string[]>([]);
  const set = (patch: Partial<Settings['faceGesture']>) => updateSettings({ faceGesture: { ...fg, ...patch } });
  const face = useFaceGesture(testing, fg,
    (a) => setEvents((ev) => [`${a === 'next' ? t('→ next') : t('← previous')} (${new Date().toLocaleTimeString()})`, ...ev].slice(0, 5)), setSample);
  const hints: Record<FaceGestureKind, string> = {
    turn: t('Turn head right = next, left = previous'),
    nod: t('Nod down = next, tilt up = previous'),
    mouth: t('Open mouth = next, pucker lips = previous'),
  };

  return (
    <section className="card" aria-labelledby="h-face">
      <h2 id="h-face">{t('Face-gesture turning')} <small className="muted">{t('(experimental)')}</small></h2>
      <p className="muted" style={{ marginTop: 0 }}>
        {t('Uses the front camera and runs face tracking locally on this device. No images are stored or sent anywhere. A red “Camera on” badge is shown while it is active.')}
      </p>
      <Row title={t('Enable in the reader')}>
        <Switch label={t('Enable face gestures')} checked={fg.enabled} onChange={(v) => set({ enabled: v })} />
      </Row>
      <Row title={t('Gesture')} hint={hints[fg.gesture]}>
        <Segmented<FaceGestureKind> label={t('Gesture')} value={fg.gesture}
          options={[{ value: 'turn', label: t('Head turn') }, { value: 'nod', label: t('Nod') }, { value: 'mouth', label: t('Mouth') }]}
          onChange={(v) => set({ gesture: v })} />
      </Row>
      <Row title={t('Sensitivity')} hint={t('Higher = smaller movement needed.')}>
        <input type="range" min={0} max={1} step={0.05} value={fg.sensitivity} aria-label={t('Sensitivity')} onChange={(e) => set({ sensitivity: Number(e.target.value) })} />
      </Row>
      <Row title={t('Cooldown')} hint={t('{s} s between turns, prevents double turns.', { s: (fg.cooldownMs / 1000).toFixed(1) })}>
        <input type="range" min={400} max={3000} step={100} value={fg.cooldownMs} aria-label={t('Cooldown')} onChange={(e) => set({ cooldownMs: Number(e.target.value) })} />
      </Row>
      <Row title={t('Swap directions')}>
        <Switch label={t('Swap directions')} checked={fg.invert} onChange={(v) => set({ invert: v })} />
      </Row>
      <div className="row">
        <button className={`btn${testing ? ' active' : ''}`} onClick={() => { setTesting(!testing); setEvents([]); setSample(null); }}>
          <Icon name="camera" />{testing ? t('Stop test') : t('Test gestures')}
        </button>
        {testing && <button className="btn ghost" onClick={face.recalibrate}>{t('Recalibrate')}</button>}
        {testing && <span className="muted">{face.error ?? t(STATUS[face.status] ?? face.status)}</span>}
      </div>
      {testing && sample && (
        <p className="small-text muted" style={{ fontFamily: 'ui-monospace, monospace' }}>
          yaw {sample.yaw.toFixed(0)}° · pitch {sample.pitch.toFixed(0)}° · mouth {sample.jawOpen.toFixed(2)} · pucker {sample.pucker.toFixed(2)}
        </p>
      )}
      {events.length > 0 && <ul className="small-text">{events.map((e, i) => <li key={i}>{e}</li>)}</ul>}
    </section>
  );
}
