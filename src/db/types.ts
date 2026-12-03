// Data model. All page-relative coordinates are normalized 0–1 relative to the
// *uncropped* PDF page (x: fraction of width, y: fraction of height), so they
// survive zoom, crop and display-mode changes. Original PDFs are never modified.

export interface Margins { top: number; right: number; bottom: number; left: number }

export interface Crop {
  all: Margins;                       // applied to every page
  pages: Record<number, Margins>;     // per-page overrides
}

export interface Score {
  id: string;
  title: string;
  composer: string;
  genre: string;
  key: string;
  tags: string[];
  instrument: string;
  notes: string;
  pdfBlobId: string;
  pageCount: number;
  /** width/height of the first page, used for layout before rendering */
  aspect: number;
  crop: Crop | null;
  createdAt: number;
  updatedAt: number;
  lastPlayedAt: number | null;
  /** folder the score lives in; missing/null (or a deleted folder) = library root */
  folderId?: string | null;
}

export interface Folder {
  id: string;
  name: string;
  /** null = top level of the library */
  parentId: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface StoredBlob { id: string; data: Blob }
export interface Thumbnail { scoreId: string; data: Blob }

export interface Layer {
  id: string;
  scoreId: string;
  name: string;
  visible: boolean;
  color: string;
  order: number;
}

export type Point = [x: number, y: number, pressure: number];

export type AnnotationData =
  | { kind: 'stroke'; tool: 'pen' | 'highlighter'; color: string; width: number; points: Point[] }
  | { kind: 'text'; color: string; size: number; x: number; y: number; text: string }
  | { kind: 'stamp'; color: string; size: number; x: number; y: number; stamp: StampId };

export interface Annotation {
  id: string;
  scoreId: string;
  layerId: string;
  pageIndex: number;
  type: AnnotationData['kind'];
  data: AnnotationData;
  createdAt: number;
}

export interface Rect { x: number; y: number; w: number; h: number }

export interface JumpLink {
  id: string;
  scoreId: string;
  source: { pageIndex: number; rect: Rect };
  target: { pageIndex: number; y: number };
  label: string;
  /** v2: fire automatically on page turn instead of on tap (data model stub) */
  auto: boolean;
  createdAt: number;
}

export interface SetlistEntry {
  /** stable id per entry, so the same score can appear several times */
  id: string;
  scoreId: string;
  startPage?: number;   // 0-based
  note?: string;
}

export interface Setlist {
  id: string;
  name: string;
  entries: SetlistEntry[];
  createdAt: number;
  updatedAt: number;
}

export type DisplayMode = 'single' | 'spread' | 'scroll';
export type NightMode = 'off' | 'invert' | 'sepia';
export type FaceGestureKind = 'turn' | 'nod' | 'mouth';

export interface Settings {
  id: 'app';
  pedalKeyMap: { next: string[]; prev: string[] };
  tapZones: boolean;
  swipe: boolean;
  displayMode: DisplayMode;
  halfPageTurn: boolean;
  nightMode: NightMode;
  brightness: number;       // 0.3–1
  keepAwake: boolean;
  autoFullscreen: boolean;
  stylusOnly: 'auto' | 'on' | 'off';
  showLinkHotspots: boolean;
  faceGesture: {
    enabled: boolean;
    gesture: FaceGestureKind;
    sensitivity: number;    // 0–1, higher = smaller movement needed
    cooldownMs: number;
    invert: boolean;
  };
  language: 'auto' | 'en' | 'de';
  librarySort: 'title' | 'composer' | 'lastPlayed' | 'added';
  libraryView: 'grid' | 'list';
}

/** Pending files shared into the PWA via the Web Share Target API */
export interface InboxItem { id: string; name: string; data: Blob; createdAt: number }

export const STAMPS = [
  '1', '2', '3', '4', '5',
  'p', 'mp', 'mf', 'f', 'ff',
  'breath', 'fermata', 'accent', 'downbow', 'upbow',
] as const;
export type StampId = (typeof STAMPS)[number];
