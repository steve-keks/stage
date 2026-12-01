# Stage — sheet music reader

Read, organise and perform from PDF sheet music: library with metadata and search,
setlists with continuous playback, annotations in layers, repeat/jump links,
half-page turns, pedal support, and optional face-gesture page turning.
Everything is stored locally on the device; nothing is uploaded.

It runs as an installable, offline-first **PWA** and as a **Windows desktop app**
(Electron wrapper around the same build).

## Install on Windows

1. Download `Stage-Setup-<version>.exe` from the [Releases page](https://github.com/steve-keks/stage/releases),
   or build it yourself (below): it is written to `release/`.
2. Run it. The installer is not code-signed, so Windows SmartScreen warns: click **More info → Run anyway**.
3. Choose the install folder; the installer adds Start menu and desktop shortcuts and an uninstaller.

Stage starts in German; switch to English under *Einstellungen → Sprache*. Your library is stored in
`%APPDATA%\Stage` and survives updates and uninstalling. An older *Notenapp* library on the same PC is
offered for import on first start.

### Build the installer yourself

```powershell
npm install
node node_modules/electron/install.js
npm run dist
```

The installer (`release/Stage-Setup-<version>.exe`, about 125 MB) is too large for git and is therefore
not committed; publish it as a GitHub Release asset.

## Commands

| Command | What it does |
|---|---|
| `npm start` | Build, then open the desktop app (Electron) |
| `npm run dev` | Vite dev server in the browser (http://localhost:5173) |
| `npm run start:dev` | Desktop shell against the running dev server (hot reload) |
| `npm run preview` | Serve the production build (PWA, service worker) on :4173 |
| `npm test` | Unit tests (Vitest) |
| `npm run test:e2e` | Build + Playwright tests (uses the installed Microsoft Edge) |
| `npm run typecheck` | TypeScript check |
| `npm run dist` | Build the Windows installer into `release/` |

First-time setup on a new machine: `npm install`, then
`node node_modules/electron/install.js` (npm's install-script policy skips Electron's binary download).
`npm run assets` (run automatically by dev/build) copies pdf.js fonts/cmaps and the MediaPipe runtime
into `public/` and downloads the face-landmarker model once.

## User manual

The in-app manual (**Help** in the top bar, F1, or Help → User manual on desktop) renders
`src/help/manual.md`. It is a copy of the *Stage — User Manual* doc on claude.ai; when one changes,
update the other. The reader diagram is redrawn there as inline SVG that follows the app theme.

## Structure

```
src/
  db/        Dexie (IndexedDB) schema, types, repository functions, settings
  lib/       pure logic: navigation (page turns), crop, search, keys, gesture detector,
             backup (zip), import, scan-to-PDF, legacy Notenapp migration, desktop bridge
  pdf/       pdf.js loading, page rendering, render cache
  reader/    performance/edit mode: Reader, PageSurface, annotation overlay, panels, hooks
  views/     Library, score dialogs, Setlists, Setlist editor, Settings, Scan
  ui/        icons, modal/confirm/toast, switches
  sw.ts      service worker: precache (offline) + Web Share Target
electron/    desktop shell (app:// protocol, menu, legacy migration, keep-awake)
tests/unit   Vitest     tests/e2e  Playwright
```

## Principles (from the spec)

- **PDFs are never modified.** Annotations, crops and links live in IndexedDB and reference
  `(scoreId, pageIndex, normalized 0–1 coordinates of the uncropped page)`.
- **Performance mode never lags or surprises.** The neighbouring views are pre-rendered and a cached
  page is painted in the same frame (measured ~0 ms per turn). No dialogs, toasts or editing in
  performance mode; annotation needs an explicit *Annotate* step. A focused control never swallows a
  pedal press.
- **Offline-first.** The service worker precaches the app, pdf.js assets and the face model.
- **Touch-first.** 44 px targets, portrait and landscape, tap zones and swipes.

## What was built, by milestone

1. **Scaffold** — Vite + React + TS PWA, Dexie layer, PDF import (file picker, drag & drop anywhere,
   Web Share Target), library grid with first-page thumbnails, reader with keys + tap zones.
2. **Metadata** — title, composer, genre, key, tags, instrument, notes (title from filename);
   search across title/composer/tags/key/genre/instrument (accent-insensitive); tag/genre/key chips;
   sort by title/composer/recently played/added; grid + list; bulk edit; delete with confirmation.
3. **Display** — single, two-page spreads, fit-to-width scrolling; half-page turns with divider;
   per-score crop (all pages or one page) with drag handles; night mode (inverted/sepia + dark UI);
   brightness dimmer; Wake Lock (plus Electron power blocker); full-screen performance mode with
   hidden UI (tap center for controls).
4. **Setlists** — create, rename, duplicate, delete; drag reorder (mouse, touch, pen); same score
   several times; per-entry start page and note; continuous playback across pieces; "3/12" progress;
   jump overlay; reader position remembered in the URL.
5. **Annotation** — pen (pressure via perfect-freehand), highlighter, stroke eraser, text, stamps
   (fingerings 1–5, p/mp/mf/f/ff, breath, fermata, accent, down/up bow); 7 colors, 3 sizes;
   undo/redo; named layers with visibility, active layer and per-layer default color;
   stylus-only mode (auto-on when a pen is detected).
6. **Jump links** — draw a source box in edit mode, turn to the destination and tap; tapping the
   hotspot in performance mode jumps, a *Return* button walks back a stack (nested jumps).
   `JumpLink.auto` is stored for the v2 "fire on page turn" feature.
7. **Hands-free** — configurable pedal key map with *Learn* mode; tap zones and swipes can be
   disabled; experimental face gestures (MediaPipe Face Landmarker, local only): head turn, nod or
   mouth; sensitivity, cooldown, swap directions, calibration, red "Camera on" badge, live test.
8. **Scan & backup** — camera capture (or photos from files), rotate/reorder, document enhancement,
   combined into an A4 PDF with pdf-lib; one-file zip backup (PDFs + metadata + annotations + links +
   setlists) with merge or replace import; tests for the core flows.

Desktop extras: migration banner that imports the old Notenapp library (pieces → scores,
concerts → setlists); File menu for import/scan/backup; window state remembered.

## Known limitations

- **Scan:** no automatic edge detection/deskew yet — pages are rotated manually and "enhanced"
  (grayscale + contrast stretch).
- **Face gestures** are experimental; direction depends on camera mirroring (there is a *Swap
  directions* switch) and need good lighting. Not usable while annotating.
- **Web Share Target** only works for the installed PWA on platforms that support it (Android/ChromeOS);
  the desktop app uses the File menu or drag & drop instead.
- **Half-page turns** apply to the single-page layout; crossing into the next setlist piece starts
  that piece on a full page.
- Annotating always uses the single-page (or two-page) layout; scroll and half-page views are
  converted while editing.
- Text annotations are single-font; stamps are vector glyphs drawn by the app.
- Storage lives in the browser profile (IndexedDB). In the PWA the app asks for persistent storage;
  use *Export backup* regularly.
