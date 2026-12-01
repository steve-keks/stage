# Build: "Stage" — a sheet music reader (PWA)

You are building a sheet music reader app for musicians who play from PDFs on a tablet during practice and live performance. Work in milestones (below), commit after each, and keep the app runnable at every step.

## Stack (use unless there is a strong reason not to; if so, explain first)
- TypeScript, React, Vite, installable PWA (offline-first, service worker)
- PDF rendering: pdf.js (`pdfjs-dist`), rendered to canvas per page
- Annotations: separate vector layer (SVG or canvas) on top of the PDF canvas, using Pointer Events (pressure, `pointerType === "pen"` for palm rejection)
- Storage: IndexedDB (via `idb` or Dexie) for PDFs (as Blobs), metadata, setlists, annotations, links. No backend in v1.
- Tests: Vitest for logic, Playwright for key flows

## Non-negotiable principles
1. **Original PDFs are never modified.** All annotations, crops and links are stored separately and reference `(scoreId, pageIndex, normalized coordinates 0–1)`.
2. **Performance mode must never lag or surprise.** Page turns < 100 ms; pre-render next and previous pages; no modal dialogs, toasts or accidental edits while in performance mode.
3. **Offline-first.** Everything works with no network after install.
4. Touch-first UI, large tap targets, usable in portrait and landscape.

## Features

### 1. Library & import
- Import PDFs via file picker, drag-and-drop, and the Web Share Target API (share a PDF into the app from other apps / cloud drive apps).
- "Scan" import: capture photos with the camera, auto-crop/deskew if feasible, combine into one PDF (pdf-lib). Basic version is fine for v1.
- Metadata per score: title, composer, genre, key, tags (free-form, multiple), instrument, notes. Auto-fill title from filename.
- Library view: grid with first-page thumbnails + list view; sort by title/composer/recently played/added.
- Full-text search across title, composer, tags, key; filter chips by tag/genre/key.
- Bulk edit metadata; delete with confirmation.
- Export/import entire library (PDFs + metadata + annotations) as a single backup file (zip).

### 2. Setlists
- Create, rename, duplicate, delete setlists; add scores; reorder by drag; same score can appear multiple times.
- Optional per-entry start page and per-entry note (e.g. "capo 2", "skip intro").
- Play a setlist: opens performance mode; turning past the last page of a piece goes to the first page of the next piece; a small, unobtrusive progress indicator ("3/12").
- Jump to any setlist entry from an overlay without leaving the setlist.

### 3. Annotation
- Tools: pen, highlighter, eraser (stroke eraser), text, and a stamp palette (fingerings 1–5, dynamics p/mp/mf/f/ff, breath mark, fermata, accents, bowing up/down).
- Colors and stroke widths; undo/redo.
- **Layers**: named layers per score (e.g. "Fingerings", "Teacher", "Gig"); toggle visibility per layer; set active layer; per-layer color default.
- Stylus-only drawing mode (finger scrolls/turns, pen draws) when a pen is detected.
- Explicit edit mode: annotation tools are only active after entering edit mode; performance mode is read-only.
- Annotations stored as vectors in normalized coordinates so they scale with zoom, crop, and display mode.

### 4. Hands-free page turning
- Bluetooth page-turner pedals typically emit keystrokes. Support configurable key mapping with defaults: ArrowRight/ArrowDown/PageDown/Space = next, ArrowLeft/ArrowUp/PageUp = previous. Include a "press your pedal" learn mode to capture the key.
- On-screen: tap right/left third of screen to turn, swipe gestures (configurable, can be disabled).
- Optional face-gesture turning (experimental, off by default): front camera + MediaPipe Face Landmarker running locally; head turn/nod or mouth gesture triggers next/previous; sensitivity slider; cooldown to avoid double turns; clear camera-on indicator; no frames stored or sent anywhere.

### 5. Repeat & jump links
- In edit mode, user drags a source hotspot (e.g. on a D.S., coda sign, repeat bar) and picks a destination (page + vertical position).
- In performance mode, tapping a source jumps to the destination; a visible "return" button appears to jump back to where they were (stack-based, supports nested jumps).
- Links can optionally be "auto" in setlist order (e.g. jump fires on the page turn instead of a tap) — v2, stub the data model now.

### 6. Display options
- Single page portrait, two-page landscape (spreads), and fit-to-width scrolling.
- **Half-page turns** (toggleable): the screen is split horizontally. On "next", only the top half is replaced with the top of the next page while the bottom half of the current page stays visible; the following "next" replaces the bottom half. The musician always sees the upcoming system before losing the current one. Show a thin divider so it's clear which half is new.
- Per-score crop margins (drag handles on a page; apply to all pages or per page), persisted.
- Night mode (inverted / sepia rendering of the PDF canvas, plus dark UI) and adjustable brightness overlay.
- Keep screen awake in performance mode (Wake Lock API).
- Full-screen performance mode with UI hidden; tap the center to reveal controls.

## Data model (starting point; refine as needed)
- `Score { id, title, composer, genre, key, tags[], instrument, notes, pdfBlobId, pageCount, crop, createdAt, lastPlayedAt }`
- `Layer { id, scoreId, name, visible, color, order }`
- `Annotation { id, scoreId, layerId, pageIndex, type, data (vector/stamp/text), createdAt }`
- `JumpLink { id, scoreId, source: {pageIndex, rect}, target: {pageIndex, y}, label }`
- `Setlist { id, name, entries: [{ scoreId, startPage?, note? }] }`
- `Settings { pedalKeyMap, turnMode, displayMode, halfPageTurn, nightMode, faceGesture: {...} }`

## Milestones
1. Scaffold PWA, IndexedDB layer, PDF import, library grid with thumbnails, basic viewer with page turning (keys + tap).
2. Metadata editing, tags, search & filters.
3. Display options: two-page, crop, night mode, half-page turns, wake lock, performance mode.
4. Setlists including continuous playback across pieces.
5. Annotation with layers, stamps, undo/redo, stylus-only mode.
6. Jump links with return stack.
7. Pedal learn mode, gesture settings, face-gesture turning (experimental).
8. Scan import, backup export/import, polish, accessibility, tests for all core flows.

## Definition of done per milestone
- Works offline after reload; no console errors; Playwright test for the main flow of that milestone; brief notes in `README.md` on what was added and any known limitations.

## Out of scope for v1
- Accounts, cloud sync, multi-device ensemble page-turn sync, score purchasing/catalogs, audio playback/metronome, OMR (music recognition). Keep the data model open for sync later.

Before writing code, reply with: your planned folder structure, any stack deviations with reasons, and open questions. Then start milestone 1.
