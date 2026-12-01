import { useEffect, useState } from 'react';
import { useImport } from '../App';
import { DEFAULT_SETTINGS, updateSettings, useSettings } from '../db/settings';
import type { FaceGestureKind, Settings } from '../db/types';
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
      if (e.usage != null) setStorage(`${(e.usage / 1024 / 1024).toFixed(1)} MB used`);
    }).catch(() => {});
  }, []);

  return (
    <main className="page">
      <h1>Settings</h1>
      <div className="settings">
        <PedalSettings map={s.pedalKeyMap} />

        <section className="card" aria-labelledby="h-gestures">
          <h2 id="h-gestures">Touch &amp; gestures</h2>
          <Row title="Tap zones" hint="Tap the left third to go back, the right third to go forward. The center always shows the controls.">
            <Switch label="Tap zones" checked={s.tapZones} onChange={(v) => updateSettings({ tapZones: v })} />
          </Row>
          <Row title="Swipe to turn" hint="Swipe left/right to turn pages.">
            <Switch label="Swipe to turn" checked={s.swipe} onChange={(v) => updateSettings({ swipe: v })} />
          </Row>
          <Row title="Stylus-only drawing" hint="When annotating: the pen draws, fingers turn pages. Auto switches on as soon as a pen is used.">
            <Segmented label="Stylus-only drawing" value={s.stylusOnly}
              options={[{ value: 'auto', label: 'Auto' }, { value: 'on', label: 'On' }, { value: 'off', label: 'Off' }]}
              onChange={(v) => updateSettings({ stylusOnly: v })} />
          </Row>
        </section>

        <section className="card" aria-labelledby="h-display">
          <h2 id="h-display">Display</h2>
          <Row title="Layout">
            <Segmented label="Layout" value={s.displayMode}
              options={[{ value: 'single', label: 'Single page' }, { value: 'spread', label: 'Two pages' }, { value: 'scroll', label: 'Scroll' }]}
              onChange={(v) => updateSettings({ displayMode: v })} />
          </Row>
          <Row title="Half-page turns" hint="Single page layout: replaces the top half first, so you always see the next system before losing the current one.">
            <Switch label="Half-page turns" checked={s.halfPageTurn} onChange={(v) => updateSettings({ halfPageTurn: v })} />
          </Row>
          <Row title="Night mode" hint="Dark interface plus inverted or sepia sheet music.">
            <Segmented label="Night mode" value={s.nightMode}
              options={[{ value: 'off', label: 'Off' }, { value: 'invert', label: 'Inverted' }, { value: 'sepia', label: 'Sepia' }]}
              onChange={(v) => updateSettings({ nightMode: v })} />
          </Row>
          <Row title="Brightness" hint="Dims the reader, e.g. on a dark stage.">
            <input type="range" min={0.3} max={1} step={0.05} value={s.brightness} aria-label="Brightness"
              onChange={(e) => updateSettings({ brightness: Number(e.target.value) })} />
          </Row>
          <Row title="Keep screen awake" hint="While a score is open.">
            <Switch label="Keep screen awake" checked={s.keepAwake} onChange={(v) => updateSettings({ keepAwake: v })} />
          </Row>
          <Row title="Full screen when reading">
            <Switch label="Full screen when reading" checked={s.autoFullscreen} onChange={(v) => updateSettings({ autoFullscreen: v })} />
          </Row>
          <Row title="Show jump link hotspots" hint="Faint boxes marking tappable repeat/coda links.">
            <Switch label="Show jump link hotspots" checked={s.showLinkHotspots} onChange={(v) => updateSettings({ showLinkHotspots: v })} />
          </Row>
        </section>

        <FaceSettings fg={s.faceGesture} />

        <section className="card" aria-labelledby="h-backup">
          <h2 id="h-backup">Library backup</h2>
          <p className="muted" style={{ marginTop: 0 }}>
            One .zip file with all PDFs, details, setlists, annotations and jump links. {storage}
          </p>
          <div className="row">
            <button className="btn primary" disabled={!!busy} onClick={exportLibrary}><Icon name="download" />Export backup</button>
            <button className="btn" disabled={!!busy} onClick={pickBackup}><Icon name="upload" />Import backup…</button>
            {busy && <span className="muted">{busy}</span>}
          </div>
        </section>

        <section className="card">
          <h2>About</h2>
          <p className="muted" style={{ margin: 0 }}>
            Stage {__APP_VERSION__} · {desktop ? 'Windows desktop app' : 'web app'} · everything is stored on this device; nothing is uploaded.
          </p>
          <div className="row" style={{ marginTop: 12 }}>
            <button className="btn" onClick={() => updateSettings({ ...DEFAULT_SETTINGS, librarySort: s.librarySort, libraryView: s.libraryView })}>
              Reset settings to defaults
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
          <button aria-label={`Remove ${keyLabel(k)}`} onClick={() => updateSettings({ pedalKeyMap: removeKey(map, action, k) })}>×</button>
        </span>
      ))}
      <button className="btn small" onClick={() => setLearning(action)}><Icon name="keyboard" size={16} />Learn</button>
    </div>
  );

  return (
    <section className="card" aria-labelledby="h-pedal">
      <h2 id="h-pedal">Page-turner pedal &amp; keys</h2>
      <p className="muted" style={{ marginTop: 0 }}>Bluetooth pedals send key presses. Press “Learn” and then your pedal to map it.</p>
      {learning && (
        <div className="learn" role="status" aria-live="assertive">
          Press your pedal (or any key) for <u>{learning === 'next' ? 'next page' : 'previous page'}</u> now… <small className="muted">(Esc to cancel)</small>
        </div>
      )}
      {!learning && lastKey && <p className="small-text" role="status">Learned: <b>{keyLabel(lastKey)}</b></p>}
      <Row title="Next page">{keys('next')}</Row>
      <Row title="Previous page">{keys('prev')}</Row>
      <div className="row"><button className="btn small ghost" onClick={() => updateSettings({ pedalKeyMap: DEFAULT_SETTINGS.pedalKeyMap })}>Restore default keys</button></div>
    </section>
  );
}

// ---------------- face gestures ----------------
function FaceSettings({ fg }: { fg: Settings['faceGesture'] }) {
  const [testing, setTesting] = useState(false);
  const [sample, setSample] = useState<FaceSample | null>(null);
  const [events, setEvents] = useState<string[]>([]);
  const set = (patch: Partial<Settings['faceGesture']>) => updateSettings({ faceGesture: { ...fg, ...patch } });
  const face = useFaceGesture(testing, fg, (a) => setEvents((ev) => [`${a === 'next' ? '→ next' : '← previous'} (${new Date().toLocaleTimeString()})`, ...ev].slice(0, 5)), setSample);

  return (
    <section className="card" aria-labelledby="h-face">
      <h2 id="h-face">Face-gesture turning <small className="muted">(experimental)</small></h2>
      <p className="muted" style={{ marginTop: 0 }}>
        Uses the front camera and runs face tracking locally on this device. No images are stored or sent anywhere.
        A red “Camera on” badge is shown while it is active.
      </p>
      <Row title="Enable in the reader">
        <Switch label="Enable face gestures" checked={fg.enabled} onChange={(v) => set({ enabled: v })} />
      </Row>
      <Row title="Gesture" hint={{ turn: 'Turn head right = next, left = previous', nod: 'Nod down = next, tilt up = previous', mouth: 'Open mouth = next, pucker lips = previous' }[fg.gesture]}>
        <Segmented<FaceGestureKind> label="Gesture" value={fg.gesture}
          options={[{ value: 'turn', label: 'Head turn' }, { value: 'nod', label: 'Nod' }, { value: 'mouth', label: 'Mouth' }]}
          onChange={(v) => set({ gesture: v })} />
      </Row>
      <Row title="Sensitivity" hint="Higher = smaller movement needed.">
        <input type="range" min={0} max={1} step={0.05} value={fg.sensitivity} aria-label="Sensitivity" onChange={(e) => set({ sensitivity: Number(e.target.value) })} />
      </Row>
      <Row title="Cooldown" hint={`${(fg.cooldownMs / 1000).toFixed(1)} s between turns, prevents double turns.`}>
        <input type="range" min={400} max={3000} step={100} value={fg.cooldownMs} aria-label="Cooldown" onChange={(e) => set({ cooldownMs: Number(e.target.value) })} />
      </Row>
      <Row title="Swap directions">
        <Switch label="Swap directions" checked={fg.invert} onChange={(v) => set({ invert: v })} />
      </Row>
      <div className="row">
        <button className={`btn${testing ? ' active' : ''}`} onClick={() => { setTesting(!testing); setEvents([]); setSample(null); }}>
          <Icon name="camera" />{testing ? 'Stop test' : 'Test gestures'}
        </button>
        {testing && <button className="btn ghost" onClick={face.recalibrate}>Recalibrate</button>}
        {testing && <span className="muted">{face.error ?? face.status}</span>}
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
