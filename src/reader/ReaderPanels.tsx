import { useEffect, useRef, useState } from 'react';
import { addLayer, deleteLayer, updateScore } from '../db/repo';
import { db } from '../db/db';
import { updateSettings } from '../db/settings';
import { STAMPS, type Layer, type Margins, type Score, type Settings, type StampId } from '../db/types';
import { clampMargins, marginsFor, setCrop, ZERO } from '../lib/crop';
import { getScoreDoc, renderPage } from '../pdf/pdf';
import { Icon } from '../ui/Icon';
import { Segmented, Switch, useUi } from '../ui/ui';
import { StampGlyph } from './annotationRender';
import { COLORS, type Tool } from './editState';
import { DPR } from './surface';

// ---------------- display options ----------------
export function DisplayPanel({ settings, faceStatus }: { settings: Settings; faceStatus: string }) {
  return (
    <div className="panel" role="dialog" aria-label="Display options">
      <h3>Display</h3>
      <Segmented label="Layout" value={settings.displayMode}
        options={[{ value: 'single', label: 'Single' }, { value: 'spread', label: 'Two pages' }, { value: 'scroll', label: 'Scroll' }]}
        onChange={(v) => updateSettings({ displayMode: v })} />
      <div className="row">
        <Switch label="Half-page turns" checked={settings.halfPageTurn} onChange={(v) => updateSettings({ halfPageTurn: v })} />
        <span>Half-page turns {settings.displayMode !== 'single' && <small className="muted">(single page layout only)</small>}</span>
      </div>
      <h3>Night mode</h3>
      <Segmented label="Night mode" value={settings.nightMode}
        options={[{ value: 'off', label: 'Off' }, { value: 'invert', label: 'Inverted' }, { value: 'sepia', label: 'Sepia' }]}
        onChange={(v) => updateSettings({ nightMode: v })} />
      <div className="row">
        <span>Brightness</span>
        <input type="range" min={0.3} max={1} step={0.05} value={settings.brightness} aria-label="Brightness"
          onChange={(e) => updateSettings({ brightness: Number(e.target.value) })} />
      </div>
      <div className="row">
        <Switch label="Keep screen awake" checked={settings.keepAwake} onChange={(v) => updateSettings({ keepAwake: v })} />
        <span>Keep screen awake</span>
      </div>
      <div className="row">
        <Switch label="Show jump link hotspots" checked={settings.showLinkHotspots} onChange={(v) => updateSettings({ showLinkHotspots: v })} />
        <span>Show jump link hotspots</span>
      </div>
      <div className="row">
        <Switch label="Face gestures" checked={settings.faceGesture.enabled}
          onChange={(v) => updateSettings({ faceGesture: { ...settings.faceGesture, enabled: v } })} />
        <span>Face-gesture turning <small className="muted">(experimental{faceStatus !== 'off' ? `, ${faceStatus}` : ''})</small></span>
      </div>
    </div>
  );
}

// ---------------- setlist jump list ----------------
export function JumpPanel({ items, current, onPick }: {
  items: { title: string; note?: string }[]; current: number; onPick: (i: number) => void;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => { ref.current?.scrollIntoView({ block: 'center' }); }, []);
  return (
    <div className="panel left" role="dialog" aria-label="Setlist">
      <h3>Setlist</h3>
      <div className="jump-list">
        {items.map((it, i) => (
          <button key={i} ref={i === current ? ref : undefined} className={i === current ? 'current' : ''} onClick={() => onPick(i)}>
            <span className="n">{i + 1}</span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: 'block' }}>{it.title}</span>
              {it.note && <small className="muted">{it.note}</small>}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

// ---------------- layers ----------------
export function LayersPanel({ scoreId, layers, activeId, onActivate }: {
  scoreId: string; layers: Layer[]; activeId: string; onActivate: (l: Layer) => void;
}) {
  const [name, setName] = useState('');
  const { confirm } = useUi();
  return (
    <div className="panel" role="dialog" aria-label="Layers">
      <h3>Layers</h3>
      {layers.map((l) => (
        <div key={l.id} className="layer-row">
          <input type="radio" name="active-layer" checked={l.id === activeId} onChange={() => onActivate(l)} aria-label={`Draw on ${l.name}`} />
          <input type="color" value={l.color} aria-label={`${l.name} color`} onChange={(e) => db.layers.update(l.id, { color: e.target.value })} />
          <input className="input name" defaultValue={l.name} aria-label="Layer name"
            onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== l.name) db.layers.update(l.id, { name: v }); }} />
          <button className="btn small icon" aria-label={l.visible ? `Hide ${l.name}` : `Show ${l.name}`}
            onClick={() => db.layers.update(l.id, { visible: !l.visible })}><Icon name={l.visible ? 'eye' : 'eyeOff'} size={16} /></button>
          <button className="btn small icon" aria-label={`Delete ${l.name}`} disabled={layers.length < 2}
            onClick={async () => {
              if (await confirm({ title: `Delete layer “${l.name}”?`, message: 'All annotations on this layer will be deleted.', ok: 'Delete', danger: true })) deleteLayer(l.id);
            }}>
            <Icon name="trash" size={16} />
          </button>
        </div>
      ))}
      <form className="row" onSubmit={async (e) => { e.preventDefault(); const l = await addLayer(scoreId, name); setName(''); onActivate(l); }}>
        <input className="input" style={{ flex: 1 }} placeholder="New layer, e.g. Fingerings" value={name} onChange={(e) => setName(e.target.value)} />
        <button className="btn" type="submit"><Icon name="plus" size={16} />Add</button>
      </form>
      <small className="muted">Hidden layers stay hidden in performance mode too.</small>
    </div>
  );
}

// ---------------- edit toolbar ----------------
const TOOLS: { id: Tool; icon: string; label: string }[] = [
  { id: 'pen', icon: 'pen', label: 'Pen' },
  { id: 'highlighter', icon: 'highlighter', label: 'Highlighter' },
  { id: 'eraser', icon: 'eraser', label: 'Eraser' },
  { id: 'text', icon: 'text', label: 'Text' },
  { id: 'stamp', icon: 'stamp', label: 'Stamps' },
  { id: 'link', icon: 'link', label: 'Jump link' },
];

export function EditToolbar(p: {
  tool: Tool; setTool: (t: Tool) => void;
  color: string; setColor: (c: string) => void;
  sizeIdx: 0 | 1 | 2; setSizeIdx: (i: 0 | 1 | 2) => void;
  stamp: StampId; setStamp: (s: StampId) => void;
  canUndo: boolean; canRedo: boolean; onUndo: () => void; onRedo: () => void;
  onLayers: () => void; layersOpen: boolean; onCrop: () => void;
  stylusOnly: boolean; stylusSetting: Settings['stylusOnly'];
}) {
  return (
    <div className="etools" role="toolbar" aria-label="Annotation tools" onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}>
      <div className="row">
        {TOOLS.map((t) => (
          <button key={t.id} className={`btn icon${p.tool === t.id ? ' active' : ''}`} title={t.label} aria-label={t.label}
            aria-pressed={p.tool === t.id} onClick={() => p.setTool(t.id)}><Icon name={t.icon} /></button>
        ))}
        <button className="btn icon" title="Crop margins" aria-label="Crop margins" onClick={p.onCrop}><Icon name="crop" /></button>
        <span className="spacer" />
        <button className="btn icon" title="Undo (Ctrl+Z)" aria-label="Undo" disabled={!p.canUndo} onClick={p.onUndo}><Icon name="undo" /></button>
        <button className="btn icon" title="Redo (Ctrl+Y)" aria-label="Redo" disabled={!p.canRedo} onClick={p.onRedo}><Icon name="redo" /></button>
        <button className={`btn${p.layersOpen ? ' active' : ''}`} onClick={p.onLayers}><Icon name="layers" />Layers</button>
        <button className={`btn${p.stylusOnly ? ' active' : ''}`} title="Stylus-only: fingers turn pages, the pen draws"
          onClick={() => updateSettings({ stylusOnly: p.stylusSetting === 'on' ? 'off' : 'on' })}>
          <Icon name="hand" />{p.stylusOnly ? 'Pen only' : 'Touch draws'}
        </button>
      </div>
      {p.tool !== 'eraser' && p.tool !== 'link' && (
        <div className="row">
          {COLORS.map((c) => (
            <button key={c} className={`swatch${p.color === c ? ' on' : ''}`} style={{ background: c }} aria-label={`Color ${c}`}
              aria-pressed={p.color === c} onClick={() => p.setColor(c)} />
          ))}
          <span style={{ width: 8 }} />
          {([0, 1, 2] as const).map((i) => (
            <button key={i} className={`btn small${p.sizeIdx === i ? ' active' : ''}`} onClick={() => p.setSizeIdx(i)}>{['S', 'M', 'L'][i]}</button>
          ))}
          {p.tool === 'stamp' && <span style={{ width: 8 }} />}
          {p.tool === 'stamp' && STAMPS.map((s) => (
            <button key={s} className={`btn small stamp-btn${p.stamp === s ? ' active' : ''}`} aria-label={`Stamp ${s}`} onClick={() => p.setStamp(s)}>
              <svg width="26" height="26" viewBox="-20 -20 40 40" aria-hidden><StampGlyph stamp={s} x={0} y={0} s={26} color="currentColor" /></svg>
            </button>
          ))}
        </div>
      )}
      {p.tool === 'link' && (
        <div className="row small-text" style={{ color: '#ccc' }}>
          Drag a box over a repeat sign, D.S. or coda, then turn to the destination and tap where it should land. Tap an existing link to select it.
        </div>
      )}
    </div>
  );
}

// ---------------- text input ----------------
export function TextEntry({ x, y, color, onDone }: { x: number; y: number; color: string; onDone: (text: string | null) => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { setTimeout(() => ref.current?.focus(), 0); }, []);
  return (
    <textarea ref={ref} className="text-input" style={{ left: x, top: y, color, position: 'fixed' }} rows={1}
      placeholder="Type, Enter to place" aria-label="Annotation text"
      onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); onDone(e.currentTarget.value.trim() || null); }
        if (e.key === 'Escape') onDone(null);
      }}
      onBlur={(e) => onDone(e.currentTarget.value.trim() || null)} />
  );
}

// ---------------- crop editor ----------------
export function CropEditor({ score, page, onClose }: { score: Score; page: number; onClose: () => void }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [m, setM] = useState<Margins>(marginsFor(score.crop, page));
  const drag = useRef<{ edge: keyof Margins; id: number } | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      const el = stageRef.current!;
      const doc = await getScoreDoc(score);
      const r = await renderPage(doc, page, el.clientWidth - 40, el.clientHeight - 40, ZERO, DPR());
      if (!alive) return;
      const c = canvasRef.current!;
      c.width = r.canvas.width;
      c.height = r.canvas.height;
      c.getContext('2d')!.drawImage(r.canvas, 0, 0);
      setSize({ w: r.cssWidth, h: r.cssHeight });
    })();
    return () => { alive = false; };
  }, [score, page]);

  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId || !size) return;
    const rect = canvasRef.current!.getBoundingClientRect();
    const fx = (e.clientX - rect.left) / rect.width;
    const fy = (e.clientY - rect.top) / rect.height;
    const v = { top: fy, bottom: 1 - fy, left: fx, right: 1 - fx }[d.edge];
    setM((cur) => clampMargins({ ...cur, [d.edge]: v }));
  };
  const handle = (edge: keyof Margins) => ({
    onPointerDown: (e: React.PointerEvent) => { e.stopPropagation(); (e.target as Element).setPointerCapture(e.pointerId); drag.current = { edge, id: e.pointerId }; },
    onPointerMove: onMove,
    onPointerUp: () => { drag.current = null; },
  });

  const save = async (scope: 'all' | number) => {
    await updateScore(score.id, { crop: setCrop(score.crop, m, scope) });
    onClose();
  };

  return (
    <div className="crop-editor" role="dialog" aria-label="Crop margins" onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}>
      <div className="rbar top" style={{ position: 'static' }}>
        <div className="title"><b>Crop margins</b><small>Drag the handles. Annotations and links stay in place.</small></div>
      </div>
      <div className="crop-stage" ref={stageRef}>
        <div className="crop-page" style={size ? { width: size.w, height: size.h } : { visibility: 'hidden' }}>
          <canvas ref={canvasRef} />
          {size && <>
            <div className="crop-shade" style={{ left: 0, right: 0, top: 0, height: `${m.top * 100}%` }} />
            <div className="crop-shade" style={{ left: 0, right: 0, bottom: 0, height: `${m.bottom * 100}%` }} />
            <div className="crop-shade" style={{ left: 0, top: `${m.top * 100}%`, bottom: `${m.bottom * 100}%`, width: `${m.left * 100}%` }} />
            <div className="crop-shade" style={{ right: 0, top: `${m.top * 100}%`, bottom: `${m.bottom * 100}%`, width: `${m.right * 100}%` }} />
            <div className="crop-handle h" style={{ top: `${m.top * 100}%`, left: `${m.left * 100}%`, right: `${m.right * 100}%` }} {...handle('top')} aria-label="Top margin" />
            <div className="crop-handle h" style={{ top: `${(1 - m.bottom) * 100}%`, left: `${m.left * 100}%`, right: `${m.right * 100}%` }} {...handle('bottom')} aria-label="Bottom margin" />
            <div className="crop-handle v" style={{ left: `${m.left * 100}%`, top: `${m.top * 100}%`, bottom: `${m.bottom * 100}%` }} {...handle('left')} aria-label="Left margin" />
            <div className="crop-handle v" style={{ left: `${(1 - m.right) * 100}%`, top: `${m.top * 100}%`, bottom: `${m.bottom * 100}%` }} {...handle('right')} aria-label="Right margin" />
          </>}
        </div>
      </div>
      <div className="rbar bottom" style={{ position: 'static', flexWrap: 'wrap' }}>
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn" onClick={() => setM(ZERO)}>Reset</button>
        <button className="btn" onClick={() => save(page)}>This page only</button>
        <button className="btn active" onClick={() => save('all')}>Apply to all pages</button>
      </div>
    </div>
  );
}
