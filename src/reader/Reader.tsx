import { useLiveQuery } from 'dexie-react-hooks';
import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react';
import { db, newId } from '../db/db';
import { addAnnotations, deleteLink, ensureDefaultLayer, markPlayed, removeAnnotations, saveLink } from '../db/repo';
import { useSettings } from '../db/settings';
import type { Annotation, JumpLink, Layer, Score, StampId } from '../db/types';
import { actionForKey } from '../lib/keys';
import {
  convertPos, effectiveMode, nextPos, prevPos, startPos, stepForPage, viewForStep,
  type Pos, type QueueEntry, type ViewMode,
} from '../lib/navigation';
import { navigate, replaceRoute } from '../router';
import { Icon } from '../ui/Icon';
import { t } from '../i18n/i18n';
import type { EditApi, TextRequest, Tool } from './editState';
import { useFaceGesture, useWakeLock } from './hooks';
import { PageOverlay } from './PageOverlay';
import { CropEditor, DisplayPanel, EditToolbar, JumpPanel, LayersPanel, TextEntry } from './ReaderPanels';
import { estimateSize, PageSurface, requestRender, type Box, type OverlayInfo } from './surface';

interface QItem { key: string; scoreId: string; startPage?: number; note?: string }
interface Op { redo: () => Promise<unknown>; undo: () => Promise<unknown> }
interface ReturnPoint { pos: Pos; scrollTop?: number }
type Panel = 'jump' | 'display' | 'layers' | null;

const EDIT_TOP = 60;
const EDIT_BOTTOM = 112;

export function Reader({ kind, id, entry: initialEntry = 0 }: { kind: 'score' | 'setlist'; id: string; entry?: number }) {
  const settings = useSettings();

  // ---------------- queue ----------------
  const [items, setItems] = useState<QItem[] | null>(null);
  useEffect(() => {
    let alive = true;
    (async () => {
      if (kind === 'score') { if (alive) setItems([{ key: id, scoreId: id }]); return; }
      const sl = await db.setlists.get(id);
      if (alive) setItems(sl ? sl.entries.map((e) => ({ key: e.id, scoreId: e.scoreId, startPage: e.startPage, note: e.note })) : []);
    })();
    return () => { alive = false; };
  }, [kind, id]);

  const scoreIds = useMemo(() => [...new Set((items ?? []).map((i) => i.scoreId))], [items]);
  const scoreList = useLiveQuery(() => db.scores.bulkGet(scoreIds), [scoreIds.join(',')]);
  const scores = useMemo(() => new Map((scoreList ?? []).filter((s): s is Score => !!s).map((s) => [s.id, s])), [scoreList]);
  const queue = useMemo(() => (items ?? []).filter((i) => scores.has(i.scoreId)), [items, scores]);
  const qEntries: QueueEntry[] = useMemo(
    () => queue.map((i) => ({ pageCount: scores.get(i.scoreId)!.pageCount, startPage: i.startPage })),
    [queue, scores],
  );

  // ---------------- modes & position ----------------
  const [editMode, setEditMode] = useState(false);
  const baseMode = effectiveMode(settings.displayMode, settings.halfPageTurn);
  const mode: ViewMode = editMode ? (baseMode === 'spread' ? 'spread' : 'single') : baseMode;
  const [nav, setNav] = useState<{ pos: Pos; mode: ViewMode } | null>(null);
  let pos: Pos | null = nav?.pos ?? null;
  if (queue.length && !nav) {
    pos = startPos(Math.max(0, Math.min(initialEntry, queue.length - 1)), qEntries, mode);
    setNav({ pos, mode });
  } else if (nav && nav.mode !== mode) {
    pos = convertPos(nav.pos, nav.mode, mode);
    setNav({ pos, mode });
  }
  if (pos && pos.entry >= queue.length && queue.length) pos = startPos(queue.length - 1, qEntries, mode);

  const current = pos ? queue[pos.entry] : undefined;
  const score = current ? scores.get(current.scoreId) : undefined;

  // ---------------- UI state ----------------
  // performance mode starts with the UI hidden; tap the center to reveal it
  const [controls, setControls] = useState(false);
  const [panel, setPanel] = useState<Panel>(null);
  const [returnStack, setReturnStack] = useState<ReturnPoint[]>([]);
  const [penSeen, setPenSeen] = useState(false);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const roRef = useRef<ResizeObserver | null>(null);
  // callback ref: the stage only mounts once the queue has loaded
  const setStage = useCallback((el: HTMLDivElement | null) => {
    roRef.current?.disconnect();
    stageRef.current = el;
    if (!el) return;
    const measure = () => setSize((s) => (s.w === el.clientWidth && s.h === el.clientHeight ? s : { w: el.clientWidth, h: el.clientHeight }));
    roRef.current = new ResizeObserver(measure);
    roRef.current.observe(el);
    measure();
  }, []);

  // auto-hide the controls a few seconds after they appear (not while editing)
  useEffect(() => {
    if (!controls || editMode || panel) return;
    const t = setTimeout(() => setControls(false), 4000);
    return () => clearTimeout(t);
  }, [controls, editMode, panel]);

  const box: Box = useMemo(() => {
    const pad = 8;
    if (mode === 'spread') return { w: (size.w - pad * 2 - 6) / 2, h: size.h - pad * 2, fitWidth: false };
    if (mode === 'scroll') return { w: Math.min(size.w - 24, 1600), h: size.h, fitWidth: true };
    return { w: size.w - pad * 2, h: size.h - pad * 2, fitWidth: false };
  }, [mode, size.w, size.h]);

  const goTo = useCallback((p: Pos) => setNav({ pos: p, mode }), [mode]);

  // ---------------- scroll mode helpers ----------------
  const scrollIntent = useRef<'top' | 'bottom' | { page: number; y: number } | null>(null);
  const atBottom = (el: HTMLElement) => el.scrollTop + el.clientHeight >= el.scrollHeight - 4;

  const scrollToPageY = (page: number, y: number) => {
    const el = stageRef.current;
    const pageEl = el?.querySelector<HTMLElement>(`[data-page="${page}"]`);
    if (!el || !pageEl) return;
    el.scrollTop = pageEl.offsetTop + pageEl.offsetHeight * y - 24;
  };

  useLayoutEffect(() => {
    if (mode !== 'scroll') return;
    const el = stageRef.current;
    const intent = scrollIntent.current;
    scrollIntent.current = null;
    if (!el || !intent) return;
    if (intent === 'top') el.scrollTop = 0;
    else if (intent === 'bottom') el.scrollTop = el.scrollHeight;
    else scrollToPageY(intent.page, intent.y);
  }, [mode, pos?.entry]);

  // ---------------- turning ----------------
  const next = useCallback(() => {
    if (!pos) return;
    if (mode === 'scroll') {
      const el = stageRef.current!;
      if (!atBottom(el)) { el.scrollTop += el.clientHeight * 0.85; return; }
      if (pos.entry < queue.length - 1) { scrollIntent.current = 'top'; goTo({ entry: pos.entry + 1, step: 0 }); }
      return;
    }
    const n = nextPos(pos, qEntries, mode);
    if (n) goTo(n);
  }, [pos, mode, qEntries, queue.length, goTo]);

  const prev = useCallback(() => {
    if (!pos) return;
    if (mode === 'scroll') {
      const el = stageRef.current!;
      if (el.scrollTop > 2) { el.scrollTop -= el.clientHeight * 0.85; return; }
      if (pos.entry > 0) { scrollIntent.current = 'bottom'; goTo({ entry: pos.entry - 1, step: 0 }); }
      return;
    }
    const p = prevPos(pos, qEntries, mode);
    if (p) goTo(p);
  }, [pos, mode, qEntries, goTo]);

  const jumpToEntry = (i: number) => {
    scrollIntent.current = 'top';
    goTo(startPos(i, qEntries, mode));
    setPanel(null);
  };

  // in scroll mode keep pos.step in sync with the page at the top (for the indicator)
  const onScroll = () => {
    if (mode !== 'scroll' || !pos) return;
    const el = stageRef.current!;
    const pagesEls = [...el.querySelectorAll<HTMLElement>('[data-page]')];
    const top = el.scrollTop + el.clientHeight * 0.3;
    let page = 0;
    for (const p of pagesEls) if (p.offsetTop <= top) page = Number(p.dataset.page);
    if (page !== pos.step) setNav({ pos: { entry: pos.entry, step: page }, mode });
  };

  // ---------------- jump links ----------------
  const jumpLink = (link: JumpLink) => {
    if (!pos || !score || link.scoreId !== score.id) return;
    setReturnStack((s) => [...s, { pos, scrollTop: mode === 'scroll' ? stageRef.current?.scrollTop : undefined }]);
    if (mode === 'scroll') scrollToPageY(link.target.pageIndex, link.target.y);
    else goTo({ entry: pos.entry, step: stepForPage(mode, link.target.pageIndex) });
  };
  const returnBack = () => {
    const top = returnStack[returnStack.length - 1];
    if (!top) return;
    setReturnStack((s) => s.slice(0, -1));
    if (top.pos.entry !== pos?.entry) scrollIntent.current = 'top';
    goTo(top.pos);
    if (mode === 'scroll' && top.scrollTop != null) requestAnimationFrame(() => { if (stageRef.current) stageRef.current.scrollTop = top.scrollTop!; });
  };

  // ---------------- data for visible + neighbouring scores ----------------
  const nearIds = useMemo(() => {
    if (!pos) return [];
    return [...new Set([pos.entry - 1, pos.entry, pos.entry + 1].map((i) => queue[i]?.scoreId).filter(Boolean))] as string[];
  }, [pos?.entry, queue]);
  const nearKey = nearIds.join(',');
  const annotations = useLiveQuery(() => db.annotations.where('scoreId').anyOf(nearIds).toArray(), [nearKey]) ?? [];
  const links = useLiveQuery(() => db.links.where('scoreId').anyOf(nearIds).toArray(), [nearKey]) ?? [];
  const layers = useLiveQuery(() => db.layers.where('scoreId').anyOf(nearIds).toArray(), [nearKey]) ?? [];
  const visibleLayers = useMemo(() => new Set(layers.filter((l) => l.visible).map((l) => l.id)), [layers]);
  const scoreLayers = useMemo(() => layers.filter((l) => l.scoreId === score?.id).sort((a, b) => a.order - b.order), [layers, score?.id]);

  // ---------------- edit mode ----------------
  const [tool, setTool] = useState<Tool>('pen');
  const [color, setColor] = useState('#1f5fbf');
  const [sizeIdx, setSizeIdx] = useState<0 | 1 | 2>(1);
  const [stamp, setStamp] = useState<StampId>('1');
  const [layerId, setLayerId] = useState('');
  const [textReq, setTextReq] = useState<TextRequest | null>(null);
  const [linkSource, setLinkSource] = useState<EditApi['linkSource']>(null);
  const [selectedLink, setSelectedLink] = useState<JumpLink | null>(null);
  const [editMsg, setEditMsg] = useState<string | null>(null);
  const [cropOpen, setCropOpen] = useState(false);
  const undoStack = useRef<Op[]>([]);
  const redoStack = useRef<Op[]>([]);
  const [, bump] = useReducer((x: number) => x + 1, 0);

  useEffect(() => {
    if (!editMode || !score) return;
    ensureDefaultLayer(score.id).then((ls) => {
      setLayerId((cur) => {
        const keep = ls.find((l) => l.id === cur);
        if (keep) return cur;
        setColor(ls[0].color);
        return ls[0].id;
      });
    });
  }, [editMode, score?.id]);

  const run = async (op: Op) => { await op.redo(); undoStack.current.push(op); redoStack.current = []; bump(); };
  const undo = async () => { const op = undoStack.current.pop(); if (!op) return; await op.undo(); redoStack.current.push(op); bump(); };
  const redo = async () => { const op = redoStack.current.pop(); if (!op) return; await op.redo(); undoStack.current.push(op); bump(); };

  const stylusOnly = settings.stylusOnly === 'on' || (settings.stylusOnly === 'auto' && penSeen);

  const editApi: EditApi | null = editMode && layerId ? {
    tool, color, sizeIdx, stamp, layerId, stylusOnly,
    addAnnotation: (a: Annotation) => run({ redo: () => addAnnotations([a]), undo: () => removeAnnotations([a.id]) }),
    eraseAnnotations: (list: Annotation[]) => run({ redo: () => removeAnnotations(list.map((a) => a.id)), undo: () => addAnnotations(list) }),
    requestText: setTextReq,
    linkSource,
    setLinkSource: (s) => { setLinkSource(s); setSelectedLink(null); setEditMsg(null); },
    pickTarget: (scoreId, pageIndex, y) => {
      if (!linkSource) return;
      if (scoreId !== linkSource.scoreId) { setEditMsg(t('The destination must be in the same score.')); return; }
      const link: JumpLink = {
        id: newId(), scoreId, source: { pageIndex: linkSource.pageIndex, rect: linkSource.rect },
        target: { pageIndex, y }, label: t('Jump to page {n}', { n: pageIndex + 1 }), auto: false, createdAt: Date.now(),
      };
      run({ redo: () => saveLink(link), undo: () => deleteLink(link.id) });
      setLinkSource(null);
      setEditMsg(null);
    },
    selectedLinkId: selectedLink?.id ?? null,
    selectLink: setSelectedLink,
  } : null;

  const leaveEdit = () => {
    setEditMode(false); setPanel(null); setLinkSource(null); setSelectedLink(null); setTextReq(null); setEditMsg(null);
  };

  // ---------------- side effects ----------------
  useWakeLock(settings.keepAwake && !!score);

  const turnRef = useRef({ next, prev });
  turnRef.current = { next, prev };
  const face = useFaceGesture(settings.faceGesture.enabled && !editMode && !!score, settings.faceGesture,
    (a) => (a === 'next' ? turnRef.current.next() : turnRef.current.prev()));

  useEffect(() => { if (score) markPlayed(score.id); }, [score?.id]);
  useEffect(() => { if (kind === 'setlist' && pos) replaceRoute(`/read/setlist/${id}/${pos.entry}`); }, [kind, id, pos?.entry]);

  // full screen performance mode
  useEffect(() => {
    if (!settings.autoFullscreen || document.fullscreenElement) return;
    let entered = false;
    document.documentElement.requestFullscreen?.().then(() => { entered = true; }).catch(() => {});
    return () => { if (entered && document.fullscreenElement) document.exitFullscreen().catch(() => {}); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const exit = () => navigate(kind === 'setlist' ? `/setlist/${id}` : score?.folderId ? `/library/${score.folderId}` : '/library');

  // keyboard: pedals, shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // only text entry blocks the pedal; a focused button/switch must never swallow a page turn
      const el = e.target as HTMLElement | null;
      const typing = !!el && (el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable
        || (el.tagName === 'INPUT' && !['checkbox', 'radio', 'button', 'range', 'color'].includes((el as HTMLInputElement).type)));
      if (typing) return;
      if (el && el !== document.body && actionForKey(settings.pedalKeyMap, e.key)) el.blur?.();
      if (e.key === 'Escape') {
        if (cropOpen) return;
        if (panel) setPanel(null);
        else if (linkSource || selectedLink) { setLinkSource(null); setSelectedLink(null); }
        else if (editMode) leaveEdit();
        else exit();
        return;
      }
      if (editMode && (e.ctrlKey || e.metaKey)) {
        const k = e.key.toLowerCase();
        if (k === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
        if (k === 'y') { e.preventDefault(); redo(); return; }
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const action = actionForKey(settings.pedalKeyMap, e.key);
      if (!action) return;
      e.preventDefault();
      if (e.repeat) return;
      if (action === 'next') next(); else prev();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // pre-render the neighbouring views so page turns are instant
  useEffect(() => {
    if (!pos || mode === 'scroll' || box.w < 20) return;
    const t = setTimeout(async () => {
      for (const p of [nextPos(pos, qEntries, mode), prevPos(pos, qEntries, mode)]) {
        if (!p) continue;
        const s = scores.get(queue[p.entry].scoreId);
        if (!s) continue;
        for (const pg of viewForStep(mode, s.pageCount, p.step).pages) await requestRender(s, pg, box).catch(() => {});
      }
    }, 16);
    return () => clearTimeout(t);
  }, [pos?.entry, pos?.step, mode, box.w, box.h, scores]);

  // ---------------- pointer: taps & swipes ----------------
  const down = useRef<{ x: number; y: number; t: number; id: number } | null>(null);
  const onStageDown = (e: React.PointerEvent) => {
    if (e.pointerType === 'pen' && !penSeen) setPenSeen(true);
    down.current = { x: e.clientX, y: e.clientY, t: e.timeStamp, id: e.pointerId };
  };
  const onStageUp = (e: React.PointerEvent) => {
    const d = down.current;
    down.current = null;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (settings.swipe && Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5 && e.timeStamp - d.t < 800) {
      if (dx < 0) next(); else prev();
      return;
    }
    if (Math.hypot(dx, dy) > 12) return;
    const linkEl = (e.target as Element).closest?.('[data-link-id]');
    if (linkEl && !editMode) {
      const link = links.find((l) => l.id === linkEl.getAttribute('data-link-id'));
      if (link) { jumpLink(link); return; }
    }
    if (panel) { setPanel(null); return; }
    const r = stageRef.current!.getBoundingClientRect();
    const fx = (e.clientX - r.left) / r.width;
    if (settings.tapZones && fx < 1 / 3) prev();
    else if (settings.tapZones && fx > 2 / 3) next();
    else if (!editMode) setControls((c) => !c);
  };

  // ---------------- rendering ----------------
  if (items === null || scoreList === undefined) return <div className="reader" />;
  if (!queue.length || !pos || !current || !score) {
    return (
      <div className="reader" style={{ alignItems: 'center', justifyContent: 'center', gap: 16 }}>
        <p>{kind === 'setlist' ? t('This setlist has no scores yet.') : t('Score not found.')}</p>
        <button className="btn" onClick={exit}><Icon name="back" />{t('Back')}</button>
      </div>
    );
  }

  const view = viewForStep(mode, score.pageCount, pos.step);
  const nightClass = settings.nightMode === 'invert' ? ' night-invert' : settings.nightMode === 'sepia' ? ' night-sepia' : '';

  const overlay = (info: OverlayInfo) => (
    <PageOverlay info={info}
      annotations={annotations.filter((a) => a.scoreId === info.score.id && a.pageIndex === info.page)}
      links={links.filter((l) => l.scoreId === info.score.id && l.source.pageIndex === info.page)}
      visibleLayers={visibleLayers} showHotspots={settings.showLinkHotspots} edit={editApi} />
  );

  const pageLabel = mode === 'scroll'
    ? t('p. {p} / {n}', { p: pos.step + 1, n: score.pageCount })
    : t('p. {p} / {n}', { p: [...view.pages].sort((a, b) => a - b).map((p) => p + 1).join('–'), n: score.pageCount });
  const progress = queue.length > 1 ? `${pos.entry + 1}/${queue.length}` : '';
  const stageStyle: React.CSSProperties = editMode ? { position: 'absolute', inset: `${EDIT_TOP}px 0 ${EDIT_BOTTOM}px 0` } : { position: 'absolute', inset: 0 };

  let content;
  if (mode === 'scroll') {
    content = (
      <div className="scroll-col">
        {Array.from({ length: score.pageCount }, (_, p) => (
          <PageSurface key={`${score.id}-${p}`} score={score} page={p} box={box} lazy overlay={overlay} testId="page" />
        ))}
      </div>
    );
  } else if (mode === 'half' && view.half) {
    const est = estimateSize(score, view.half.bottom, box);
    content = (
      <div className="views">
        <div className="half-wrap" style={{ width: est.w, height: est.h }}>
          <div className="half-layer top"><PageSurface score={score} page={view.half.top} box={box} overlay={overlay} testId="page" /></div>
          <div className="half-layer bottom"><PageSurface score={score} page={view.half.bottom} box={box} overlay={overlay} /></div>
          {view.half.top !== view.half.bottom && <div className="half-divider" aria-hidden />}
        </div>
      </div>
    );
  } else {
    content = (
      <div className="views">
        {view.pages.map((p, i) => <PageSurface key={`slot${i}`} score={score} page={p} box={box} overlay={overlay} testId="page" />)}
      </div>
    );
  }

  const showBars = controls || editMode;

  return (
    <div className={`reader${settings.nightMode !== 'off' ? ' night' : ''}${mode === 'scroll' ? ' scrollmode' : ''}${nightClass}`}
      data-testid="reader" data-mode={mode}>
      <div ref={setStage} className={`stage${mode === 'scroll' ? ' scroll' : ''}`} style={stageStyle}
        onPointerDown={onStageDown} onPointerUp={onStageUp} onPointerCancel={() => { down.current = null; }} onScroll={onScroll}>
        {content}
      </div>

      {settings.brightness < 1 && <div className="brightness" style={{ opacity: 1 - settings.brightness }} />}

      {!editMode && (
        <div className="indicator" data-testid="indicator">
          {[progress, pageLabel, current.note].filter(Boolean).join(' · ')}
        </div>
      )}
      {face.status !== 'off' && face.status !== 'error' && (
        <div className="camera-on" role="status">{t('Camera on')}{face.status === 'calibrating' || face.status === 'starting' ? ` · ${t('look at the screen')}` : ''}</div>
      )}
      {returnStack.length > 0 && !editMode && (
        <button className="return-btn" onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()} onClick={returnBack}>
          <Icon name="return" />{t('Return')}{returnStack.length > 1 ? ` (${returnStack.length})` : ''}
        </button>
      )}

      {showBars && (
        <div className="rbar top" onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}>
          {editMode
            ? <button className="btn active" onClick={leaveEdit}><Icon name="check" />{t('Done')}</button>
            : <button className="btn icon" aria-label={t('Close')} title={t('Close (Esc)')} onClick={exit}><Icon name="back" /></button>}
          <div className="title">
            <b>{score.title}</b>
            <small>{[progress && t('Piece {p}', { p: progress }), score.composer, pageLabel, current.note].filter(Boolean).join(' · ')}</small>
          </div>
          {editMode && <>
            <button className="btn icon" aria-label={t('Previous page')} onClick={prev}><Icon name="prev" /></button>
            <button className="btn icon" aria-label={t('Next page')} onClick={next}><Icon name="next" /></button>
          </>}
          {!editMode && queue.length > 1 && (
            <button className={`btn${panel === 'jump' ? ' active' : ''}`} onClick={() => setPanel(panel === 'jump' ? null : 'jump')}>
              <Icon name="setlist" /><span>{pos.entry + 1}/{queue.length}</span>
            </button>
          )}
          {!editMode && <button className={`btn icon${panel === 'display' ? ' active' : ''}`} aria-label={t('Display options')} title={t('Display options')}
            onClick={() => setPanel(panel === 'display' ? null : 'display')}><Icon name="display" /></button>}
          {!editMode && <button className="btn" aria-label={t('Annotate')} onClick={() => { setEditMode(true); setPanel(null); setControls(true); }}><Icon name="edit" /><span>{t('Annotate')}</span></button>}
          <button className="btn icon" aria-label={t('Full screen')} title={t('Full screen')} onClick={() => {
            if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.().catch(() => {});
          }}><Icon name="fullscreen" /></button>
        </div>
      )}

      {controls && !editMode && (
        <div className="rbar bottom" onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}>
          {queue.length > 1 && <button className="btn icon" aria-label={t('Previous piece')} disabled={pos.entry === 0} onClick={() => jumpToEntry(pos.entry - 1)}><Icon name="first" /></button>}
          <button className="btn icon" aria-label={t('Previous page')} onClick={prev}><Icon name="prev" /></button>
          <span style={{ minWidth: 110, textAlign: 'center' }}>{pageLabel}</span>
          <button className="btn icon" aria-label={t('Next page')} onClick={next}><Icon name="next" /></button>
          {queue.length > 1 && <button className="btn icon" aria-label={t('Next piece')} disabled={pos.entry === queue.length - 1} onClick={() => jumpToEntry(pos.entry + 1)}><Icon name="last" /></button>}
        </div>
      )}

      <div onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}>
        {panel === 'display' && <DisplayPanel settings={settings} faceStatus={face.error ?? face.status} />}
        {panel === 'jump' && (
          <JumpPanel current={pos.entry} onPick={jumpToEntry}
            items={queue.map((q) => ({ title: scores.get(q.scoreId)?.title ?? '?', note: q.note }))} />
        )}
        {panel === 'layers' && editMode && (
          <LayersPanel scoreId={score.id} layers={scoreLayers} activeId={layerId}
            onActivate={(l: Layer) => { setLayerId(l.id); setColor(l.color); }} />
        )}
      </div>

      {editMode && (
        <EditToolbar tool={tool} setTool={(t) => { setTool(t); setLinkSource(null); setSelectedLink(null); }}
          color={color} setColor={setColor} sizeIdx={sizeIdx} setSizeIdx={setSizeIdx} stamp={stamp} setStamp={setStamp}
          canUndo={undoStack.current.length > 0} canRedo={redoStack.current.length > 0} onUndo={undo} onRedo={redo}
          onLayers={() => setPanel(panel === 'layers' ? null : 'layers')} layersOpen={panel === 'layers'}
          onCrop={() => setCropOpen(true)} stylusOnly={stylusOnly} stylusSetting={settings.stylusOnly} />
      )}

      {editMode && (linkSource || selectedLink || editMsg) && (
        <div className="edit-banner" role="status" onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}>
          {linkSource && <><span>{editMsg ?? t('Now turn to the destination and tap where the jump should land.')}</span>
            <button className="btn" onClick={() => { setLinkSource(null); setEditMsg(null); }}>{t('Cancel')}</button></>}
          {!linkSource && selectedLink && <>
            <span>{selectedLink.label}</span>
            <button className="btn" onClick={() => { const l = selectedLink; run({ redo: () => deleteLink(l.id), undo: () => saveLink(l) }); setSelectedLink(null); }}>
              <Icon name="trash" size={16} />{t('Delete')}
            </button>
            <button className="btn" onClick={() => setSelectedLink(null)}>{t('Done')}</button>
          </>}
          {!linkSource && !selectedLink && editMsg && <span>{editMsg}</span>}
        </div>
      )}

      {textReq && (
        <TextEntry x={textReq.clientX} y={textReq.clientY} color={color} onDone={(text) => {
          const req = textReq;
          setTextReq(null);
          if (!text || !editApi) return;
          editApi.addAnnotation({
            id: newId(), scoreId: req.scoreId, layerId, pageIndex: req.page, type: 'text', createdAt: Date.now(),
            data: { kind: 'text', color, size: [0.018, 0.025, 0.035][sizeIdx], x: req.x, y: req.y, text },
          });
        }} />
      )}

      {cropOpen && <CropEditor score={score} page={view.pages[0]} onClose={() => setCropOpen(false)} />}
    </div>
  );
}
