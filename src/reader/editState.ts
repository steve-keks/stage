import type { Annotation, JumpLink, Rect, StampId } from '../db/types';

export type Tool = 'pen' | 'highlighter' | 'eraser' | 'text' | 'stamp' | 'link';

export const SIZES: Record<'pen' | 'highlighter' | 'text' | 'stamp', [number, number, number]> = {
  pen: [0.0016, 0.0028, 0.0045],
  highlighter: [0.01, 0.016, 0.024],
  text: [0.018, 0.025, 0.035],
  stamp: [0.024, 0.034, 0.048],
};

export const COLORS = ['#1f5fbf', '#c0392b', '#2e8b57', '#8e44ad', '#d35400', '#111111', '#f1c40f'];

export interface TextRequest { scoreId: string; page: number; x: number; y: number; clientX: number; clientY: number }

export interface EditApi {
  tool: Tool;
  color: string;
  sizeIdx: 0 | 1 | 2;
  stamp: StampId;
  layerId: string;
  /** finger input should turn pages / scroll instead of drawing */
  stylusOnly: boolean;
  addAnnotation(a: Annotation): void;
  eraseAnnotations(a: Annotation[]): void;
  requestText(t: TextRequest): void;
  /** link tool: source being placed (waiting for a destination) */
  linkSource: { scoreId: string; pageIndex: number; rect: Rect } | null;
  setLinkSource(s: { scoreId: string; pageIndex: number; rect: Rect } | null): void;
  pickTarget(scoreId: string, pageIndex: number, y: number): void;
  selectedLinkId: string | null;
  selectLink(l: JumpLink | null): void;
}
