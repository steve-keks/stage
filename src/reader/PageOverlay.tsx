import { useRef, useState } from 'react';
import { newId } from '../db/db';
import type { Annotation, JumpLink, Point } from '../db/types';
import { cropViewBox } from '../lib/crop';
import { AnnotationShape, hitTest, polylinePath, strokePath, U } from './annotationRender';
import { SIZES, type EditApi } from './editState';
import type { OverlayInfo } from './surface';

interface Props {
  info: OverlayInfo;
  annotations: Annotation[];
  links: JumpLink[];
  visibleLayers: Set<string>;
  showHotspots: boolean;
  edit: EditApi | null;
}

const ERASER_R = 0.012;

export function PageOverlay({ info, annotations, links, visibleLayers, showHotspots, edit }: Props) {
  const { aspect, margins, score, page } = info;
  const vb = cropViewBox(margins, aspect);
  const svgRef = useRef<SVGSVGElement>(null);
  const active = useRef<{ id: number; kind: 'draw' | 'erase' | 'link' | 'tap'; x0: number; y0: number } | null>(null);
  const [draft, setDraft] = useState<Point[] | null>(null);
  const [erased, setErased] = useState<Set<string>>(new Set());
  const [linkDraft, setLinkDraft] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);

  const toNorm = (clientX: number, clientY: number) => {
    const r = svgRef.current!.getBoundingClientRect();
    const fx = (clientX - r.left) / r.width;
    const fy = (clientY - r.top) / r.height;
    return {
      x: margins.left + fx * (1 - margins.left - margins.right),
      y: margins.top + fy * (1 - margins.top - margins.bottom),
    };
  };

  const handles = (e: React.PointerEvent) => {
    if (!edit) return false;
    if (edit.stylusOnly && e.pointerType === 'touch') return false; // finger turns pages
    if (e.pointerType === 'mouse' && e.button !== 0) return false;
    return true;
  };

  const eraseAt = (x: number, y: number) => {
    const hits = annotations.filter((a) => !erased.has(a.id) && visibleLayers.has(a.layerId) && hitTest(a.data, x, y, ERASER_R, aspect));
    if (hits.length) setErased((s) => new Set([...s, ...hits.map((h) => h.id)]));
  };

  const onDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!edit || !handles(e)) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const { x, y } = toNorm(e.clientX, e.clientY);
    const p = e.pointerType === 'pen' ? e.pressure || 0.5 : 0.5;
    const tool = edit.tool;
    if (edit.linkSource || tool === 'text' || tool === 'stamp') {
      active.current = { id: e.pointerId, kind: 'tap', x0: x, y0: y };
    } else if (tool === 'link') {
      const linkEl = (e.target as Element).closest('[data-link-id]');
      if (linkEl) {
        edit.selectLink(links.find((l) => l.id === linkEl.getAttribute('data-link-id')) ?? null);
        active.current = null;
        return;
      }
      edit.selectLink(null);
      active.current = { id: e.pointerId, kind: 'link', x0: x, y0: y };
      setLinkDraft({ x0: x, y0: y, x1: x, y1: y });
    } else if (tool === 'eraser') {
      active.current = { id: e.pointerId, kind: 'erase', x0: x, y0: y };
      eraseAt(x, y);
    } else {
      active.current = { id: e.pointerId, kind: 'draw', x0: x, y0: y };
      setDraft([[x, y, p]]);
    }
  };

  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const a = active.current;
    if (!a || a.id !== e.pointerId) return;
    e.stopPropagation();
    const evs = (e.nativeEvent.getCoalescedEvents?.() ?? []).length ? e.nativeEvent.getCoalescedEvents() : [e.nativeEvent];
    if (a.kind === 'draw') {
      const pts = evs.map((ev) => {
        const { x, y } = toNorm(ev.clientX, ev.clientY);
        return [x, y, ev.pointerType === 'pen' ? ev.pressure || 0.5 : 0.5] as Point;
      });
      setDraft((d) => (d ? [...d, ...pts] : d));
    } else if (a.kind === 'erase') {
      for (const ev of evs) { const { x, y } = toNorm(ev.clientX, ev.clientY); eraseAt(x, y); }
    } else if (a.kind === 'link') {
      const { x, y } = toNorm(e.clientX, e.clientY);
      setLinkDraft((d) => (d ? { ...d, x1: x, y1: y } : d));
    }
  };

  const onUp = (e: React.PointerEvent<SVGSVGElement>) => {
    const a = active.current;
    if (!a || a.id !== e.pointerId || !edit) return;
    e.stopPropagation();
    active.current = null;
    const { x, y } = toNorm(e.clientX, e.clientY);
    const color = edit.color;
    const base = { id: newId(), scoreId: score.id, layerId: edit.layerId, pageIndex: page, createdAt: Date.now() };

    if (a.kind === 'draw' && draft) {
      const tool = edit.tool === 'highlighter' ? 'highlighter' : 'pen';
      const pts = draft.length > 1 ? draft : [...draft, [draft[0][0] + 0.0005, draft[0][1], draft[0][2]] as Point];
      edit.addAnnotation({
        ...base, type: 'stroke',
        data: { kind: 'stroke', tool, color, width: SIZES[tool][edit.sizeIdx], points: pts.map(([px, py, pp]) => [round(px), round(py), round(pp)]) },
      });
      setDraft(null);
    } else if (a.kind === 'erase') {
      const gone = annotations.filter((an) => erased.has(an.id));
      if (gone.length) edit.eraseAnnotations(gone);
      setErased(new Set());
    } else if (a.kind === 'link' && linkDraft) {
      const rect = {
        x: Math.min(linkDraft.x0, x), y: Math.min(linkDraft.y0, y),
        w: Math.abs(x - linkDraft.x0), h: Math.abs(y - linkDraft.y0),
      };
      setLinkDraft(null);
      if (rect.w * aspect > 0.015 && rect.h > 0.01) edit.setLinkSource({ scoreId: score.id, pageIndex: page, rect });
    } else if (a.kind === 'tap') {
      if (Math.hypot((x - a.x0) * aspect, y - a.y0) > 0.02) return;
      if (edit.linkSource) edit.pickTarget(score.id, page, y);
      else if (edit.tool === 'text') edit.requestText({ scoreId: score.id, page, x, y, clientX: e.clientX, clientY: e.clientY });
      else if (edit.tool === 'stamp') {
        edit.addAnnotation({ ...base, type: 'stamp', data: { kind: 'stamp', color, size: SIZES.stamp[edit.sizeIdx], x, y, stamp: edit.stamp } });
      }
    }
  };

  const visible = annotations.filter((a) => visibleLayers.has(a.layerId) && !erased.has(a.id));
  const editing = !!edit;
  const sel = edit?.selectedLinkId;
  const src = edit?.linkSource;

  return (
    <svg
      ref={svgRef}
      className="overlay"
      viewBox={`${vb.x * U} ${vb.y * U} ${vb.w * U} ${vb.h * U}`}
      preserveAspectRatio="none"
      style={{ pointerEvents: editing ? 'auto' : 'none', touchAction: 'none' }}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={() => { active.current = null; setDraft(null); setLinkDraft(null); setErased(new Set()); }}
      data-testid="page-overlay"
    >
      {editing && <rect x={vb.x * U} y={vb.y * U} width={vb.w * U} height={vb.h * U} fill="transparent" />}
      {visible.map((a) => <AnnotationShape key={a.id} data={a.data} aspect={aspect} />)}
      {draft && edit && (edit.tool === 'highlighter'
        ? <path d={polylinePath(draft, aspect)} fill="none" stroke={edit.color} strokeOpacity={0.35}
            strokeWidth={SIZES.highlighter[edit.sizeIdx] * U} strokeLinecap="round" strokeLinejoin="round" />
        : <path d={strokePath(draft, SIZES.pen[edit.sizeIdx], aspect, draft.some((p) => p[2] !== 0.5), false)} fill={edit.color} />)}
      {links.map((l) => (
        <rect key={l.id} data-link-id={l.id}
          className={`link-hot${editing ? (sel === l.id ? ' editing' : '') : showHotspots ? '' : ' hidden'}`}
          x={l.source.rect.x * aspect * U} y={l.source.rect.y * U} width={l.source.rect.w * aspect * U} height={l.source.rect.h * U}
          rx={6} strokeWidth={2} vectorEffect="non-scaling-stroke"
          style={{ pointerEvents: editing && edit?.tool !== 'link' ? 'none' : 'all', cursor: 'pointer' }}>
          <title>{l.label}</title>
        </rect>
      ))}
      {editing && links.filter((l) => l.id === sel).map((l) => l.target.pageIndex === page && (
        <line key="t" className="link-target-line" x1={vb.x * U} x2={(vb.x + vb.w) * U} y1={l.target.y * U} y2={l.target.y * U} vectorEffect="non-scaling-stroke" />
      ))}
      {src && src.scoreId === score.id && src.pageIndex === page && (
        <rect className="link-hot editing" x={src.rect.x * aspect * U} y={src.rect.y * U} width={src.rect.w * aspect * U} height={src.rect.h * U}
          rx={6} strokeWidth={2} vectorEffect="non-scaling-stroke" />
      )}
      {linkDraft && (
        <rect className="link-hot editing"
          x={Math.min(linkDraft.x0, linkDraft.x1) * aspect * U} y={Math.min(linkDraft.y0, linkDraft.y1) * U}
          width={Math.abs(linkDraft.x1 - linkDraft.x0) * aspect * U} height={Math.abs(linkDraft.y1 - linkDraft.y0) * U}
          rx={6} strokeWidth={2} vectorEffect="non-scaling-stroke" />
      )}
    </svg>
  );
}

const round = (v: number) => Math.round(v * 100000) / 100000;
