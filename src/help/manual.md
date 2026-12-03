# Stage — User Manual

Stage is a sheet music reader for practice and live performance: import your PDFs, arrange them into setlists, annotate them, and turn pages by tap, keyboard, Bluetooth pedal or face gesture. Everything stays on your computer; your original PDFs are never changed.

## Getting started

Start Stage from its desktop or Start menu shortcut. It opens on your **Library**; the bar at the top switches between the three main screens.

| Screen | What you do there |
| --- | --- |
| Library | Import, find and organise scores in folders |
| Setlists | Put scores in concert order and play them one after another |
| Help | This manual |
| Settings | Language, pedal keys, touch gestures, display defaults, face gestures, backup |

Opening a score switches to the **reader**, a full-screen view for playing. Press Esc or the back arrow to return. This manual is also built into the app: click Help in the top bar or press F1.

### Language

Stage is available in English and German and starts in German. Under **Settings → Language** choose **Automatic** (the language of your system), **Deutsch** or **English**. The change applies immediately, including the menu and this manual.

### Bringing over your old Notenapp library

If you used the earlier Notenapp, Stage shows a banner on the Library screen the first time it starts: *Found your old Notenapp library*.

1. Click **Import into Stage**.
2. Wait until the counter finishes. Every piece becomes a score, every concert becomes a setlist (its date is added to the name).
3. The banner disappears and does not come back. Your old Notenapp files are only read, never changed.

Click **Dismiss** instead if you don't want the old library; the banner then stays away.

### Menu bar

| Menu | Items |
| --- | --- |
| File | Import PDFs (Ctrl+O), Scan with camera, Export backup (Ctrl+S), Import backup, Exit |
| Go | Library (Ctrl+1), Setlists (Ctrl+2), Settings (Ctrl+,) |
| View | Full screen (F11), zoom in/out, actual size, reload |
| Help | User manual (F1), About Stage |

## The reader at a glance

<figure class="manual-figure">
<svg viewBox="0 0 760 420" role="img" aria-label="Tap the right third to go forward, the left third to go back, the center for the controls">
<text class="mf-title" x="24" y="32">Tap the right third to go forward, the left third to go back</text>
<rect class="mf-frame" x="24" y="52" width="712" height="344" rx="8"/>
<rect class="mf-band" x="32" y="60" width="696" height="32" rx="8"/>
<text class="mf-small" x="380" y="80" text-anchor="middle">Top bar (center tap): close · title · setlist · display options · Annotate · full screen</text>
<rect class="mf-zone" x="32" y="100" width="225.3" height="244" rx="8"/>
<text class="mf-name" x="142.7" y="206" text-anchor="middle">Previous page</text>
<text class="mf-small" x="142.7" y="230" text-anchor="middle">tap or click · swipe to the right</text>
<text class="mf-small" x="142.7" y="248" text-anchor="middle">← ↑ Page Up</text>
<rect class="mf-mid" x="265.3" y="100" width="229.3" height="244" rx="8"/>
<text class="mf-name" x="380" y="206" text-anchor="middle">Show / hide controls</text>
<text class="mf-small" x="380" y="230" text-anchor="middle">tap the center</text>
<text class="mf-small" x="380" y="248" text-anchor="middle">opens the top and bottom bars</text>
<rect class="mf-zone" x="502.7" y="100" width="225.3" height="244" rx="8"/>
<text class="mf-name" x="617.3" y="206" text-anchor="middle">Next page</text>
<text class="mf-small" x="617.3" y="230" text-anchor="middle">tap or click · swipe to the left</text>
<text class="mf-small" x="617.3" y="248" text-anchor="middle">→ ↓ Page Down · Space</text>
<rect class="mf-chip" x="40" y="300" width="150" height="28" rx="14"/>
<text class="mf-chiptext" x="115" y="318" text-anchor="middle">Return (after a jump)</text>
<rect class="mf-chip" x="560" y="300" width="164" height="28" rx="14"/>
<text class="mf-chiptext" x="642" y="318" text-anchor="middle">3/12 · p. 2 / 4 · capo 2</text>
<rect class="mf-band" x="32" y="352" width="696" height="32" rx="8"/>
<text class="mf-small" x="380" y="372" text-anchor="middle">Bottom bar (center tap): ‹ page › and previous / next piece</text>
</svg>
</figure>

In performance mode only the music, the page indicator (bottom right) and, after a jump, the Return button (bottom left) are visible. The bars appear when you tap the center.

## Your library

The Library shows your folders and every score with a thumbnail of its first page. Click a score to open it in the reader.

### Importing PDFs

Use any of these; you can import many files at once:

- Click **Import PDFs** (or File → Import PDFs, Ctrl+O) and pick the files.
- Drag PDF files from Explorer anywhere onto the Stage window.
- On a phone or tablet with the installed web version: share a PDF to Stage from another app.

If a folder is open, new scores go straight into it; this also applies to scans. The title is taken from the file name (underscores become spaces). Files that aren't real PDFs are skipped with a message.

### Scanning paper sheets

1. Click **Scan**. Allow camera access if Windows asks.
2. Hold the sheet in view and click **Capture page** for each page. No camera? Use **Add photos…** to pick image files instead.
3. Under each thumbnail you can move the page left, rotate it, or remove it.
4. Leave **Enhance** ticked for black-and-white, high-contrast pages.
5. Enter a title and click **Create PDF**. The scan is added to your library like any imported PDF.

There is no automatic edge detection: frame the page well and rotate it yourself if needed.

### Score details

Click the pencil on a score to edit its details: title, composer, genre, key, instrument, tags and notes. Tags are separated by commas (for example *march, christmas, gig*). Fields suggest values you've used before. The same window has a **Delete** button.

### Finding scores

- **Search** matches title, composer, tags, key, genre and instrument, in the open folder and every folder inside it. From the top level you search the whole library. Each hit shows which folder it is in (📁). Every word you type must match; accents don't matter (*bohmischer* finds *Böhmischer*).
- **Filter chips** under the search bar narrow by tag, genre or key. Several tags must all apply. **Clear** removes the filters.
- **Sort** by title, composer, recently played or recently added.
- Switch between **grid** (thumbnails) and **list** view with the two buttons next to Sort. Stage remembers your choice.

### Editing or deleting several scores

1. Click **Select**, then click the scores (or **All** in the bar at the bottom).
2. Choose **Edit** to set composer, genre, key or instrument, or to add or remove tags, for all of them. Only fields you fill in are changed.
3. Or choose **Move to folder**, **Add to setlist**, or **Delete**.

Deleting asks for confirmation and cannot be undone: the PDF, its annotations and jump links are removed, and the score disappears from every setlist.

### Organising scores in folders

Folders let you sort your music, for example by ensemble, occasion or line-up (*Choir › Christmas*, *Big band*). Folders can contain more folders, as deep as you like. Every score lives in exactly one folder or at the top level of the library.

- **Create a folder:** click **New folder**, type a name and click **Create folder**. The folder is created inside the folder that is currently open.
- **Open a folder:** click a folder tile. The path above it (*Library › Choir › Christmas*) shows where you are; click any part of it to go back up. Each tile shows how many scores the folder and its subfolders contain.
- **File scores:** click **Select**, pick the scores and click **Move to folder**. Click your way to the target folder and confirm with **Move into “…”**. You can also create a **New folder** there. **Move to library root** takes scores out of all folders again.
- **Rename, move, delete:** click the pencil on a folder tile. A folder moves together with everything in it.

Deleting a folder removes only the folder: the scores and subfolders inside it move up one level. No score is ever deleted this way.

If you open a score from a folder and close the reader, you return to that folder. Backups include your folders.

## Reading and turning pages

The reader opens full screen with all controls hidden, so only the music shows. A small indicator in the bottom-right corner shows the page (for example *p. 2 / 4*), and in a setlist also the piece (*3/12*) and the entry's note.

### Turning pages

| To go | Tap or click | Swipe | Keyboard or pedal |
| --- | --- | --- | --- |
| Forward | Right third of the screen | Right to left | →, ↓, Page Down, Space |
| Back | Left third of the screen | Left to right | ←, ↑, Page Up |

Turning past the last page of a piece goes straight to the next piece of the setlist; turning back from the first page goes to the last page of the previous piece. Stage prepares the next and previous pages in advance, so turns are instant.

### The controls

Tap the **middle** of the screen to show the controls; tap the middle again to hide them (they also hide by themselves after a few seconds).

- **Top bar:** back arrow (close), title and page, the setlist button (*3/12*, opens the list of pieces), **Display options**, **Annotate**, and full screen.
- **Bottom bar:** previous/next page, and in a setlist previous/next piece.

Press **Esc** to close an open panel, or to leave the reader.

### Display options

Open them with the screen icon in the top bar. Changes apply immediately and are remembered.

| Option | What it does |
| --- | --- |
| Single | One page, as large as fits |
| Two pages | Two pages side by side; each piece starts on the left |
| Scroll | Pages one below the other at full width; a page turn scrolls down most of a screen |
| Half-page turns | Single layout only. A turn first replaces only the **top half** with the next page while the bottom of the current page stays; the next turn replaces the bottom half. A coloured line marks the border. You always see the coming system before the current one disappears. |
| Night mode | *Inverted* (white notes on black) or *Sepia*, plus a dark interface |
| Brightness | Dims the screen, e.g. on a dark stage |
| Keep screen awake | Stops the screen from turning off while a score is open |
| Show jump link hotspots | Shows or hides the faint boxes of jump links (they work either way) |
| Face-gesture turning | Turns on camera page turning (see *Pedals and hands-free turning*) |

Whether the reader opens full screen is set in **Settings → Display → Full screen when reading**.

## Setlists

A setlist puts scores in concert order so you can play straight through without going back to the library.

### Creating a setlist

1. Open **Setlists**, type a name (for example *Spring concert 2027*) and click **Create setlist**. The editor opens.
2. On the right, under **Add from library**, you see your folders and scores. Click a folder to open it, and the path above the list to go back. Click a score to add it to the end of the running order. A score can be added more than once (for example a reprise).
   - **Add all …** adds every score in the open folder (sorted by title) to the end at once.
   - Search covers the open folder and every folder inside it; each hit shows which folder it is in.
3. Changes are saved automatically.

You can also add scores from the Library: **Select** them, then **Add to setlist**.

### Arranging the running order

- Drag a piece by its handle (the dotted grip on the left) to a new position. This works with mouse, finger and pen.
- Or use the ↑ ↓ buttons on the right of each row.
- ✕ removes a piece from the setlist (the score stays in your library).
- ▶ on a row starts playing from that piece.

### Start page and note

Click **…** on a row to set:

- **Start page** — where the piece opens in this setlist (for example skip a title page). You can still turn back before it.
- **Note** — a reminder such as *capo 2* or *skip intro*. It appears in the reader's page indicator while that piece is open.

### Playing a setlist

Click **Play** on the setlist (or in the editor). The reader opens on the first piece and keeps going from piece to piece as you turn pages. The corner indicator shows where you are, e.g. *3/12 · p. 1 / 2 · capo 2*.

To jump to any piece: tap the middle of the screen, click the **3/12** button in the top bar, and pick the piece from the list. The previous/next piece buttons in the bottom bar skip a whole piece.

If you close the reader, Stage remembers which piece you were on.

### Managing setlists

On the Setlists screen each card has **Play**, **Edit**, and buttons to **rename**, **duplicate** (handy as a starting point for the next concert) and **delete**. Deleting a setlist never deletes scores.

## Annotating

Annotations are drawn on a layer over the music; the PDF itself is never changed. While you perform, annotations are read-only: you can only draw after switching to edit mode, so nothing gets marked by accident.

### Entering and leaving edit mode

1. In the reader, tap the middle of the screen and click **Annotate**.
2. The toolbar appears at the bottom. Turn pages with the ‹ › buttons at the top right or the keyboard (taps on the page now draw).
3. Click **Done** (top left) when finished. Everything is saved as you go.

In edit mode the reader always shows single pages (or two pages if you use that layout); scroll and half-page views come back when you click Done.

### Tools

| Tool | How to use it |
| --- | --- |
| Pen | Draw freely. With a pressure-sensitive pen the line follows your pressure. |
| Highlighter | Wide, see-through strokes for marking passages |
| Eraser | Drag over a mark to remove it (whole strokes, stamps or texts) |
| Text | Tap where the text should go, type, press Enter (Shift+Enter for a new line, Esc to cancel) |
| Stamps | Pick a symbol in the second row, then tap the page to place it |
| Jump link | Creates a tappable jump for repeats and codas (see *Jump links*) |
| Crop margins | Trims white borders (see below) |

The stamps are: fingerings 1–5; dynamics *p*, *mp*, *mf*, *f*, *ff*; breath mark; fermata; accent; down-bow and up-bow.

Below the tools, choose one of seven **colours** and a size: **S**, **M** or **L**.

### Undo and redo

Use the ↶ ↷ buttons or Ctrl+Z / Ctrl+Y (Ctrl+Shift+Z also redoes). Undo covers drawing, erasing, stamps, text and jump links made in this session.

### Layers

Layers keep different kinds of markings apart, for example *Fingerings*, *Teacher* and *Gig*. Each score starts with a *Default* layer. Click **Layers** in the toolbar to:

- add a layer (type a name, click **Add**);
- choose the layer you draw on (the round button); the drawing colour switches to that layer's colour;
- change a layer's colour or rename it;
- hide or show a layer with the eye icon — hidden layers stay hidden while performing too;
- delete a layer and all its markings (asks first).

### Pen-only mode

With a tablet pen you may want the pen to draw and your finger to turn pages. The **Pen only / Touch draws** button in the toolbar switches this. In *Auto* (the default, in Settings) pen-only switches on by itself the first time Stage sees a pen.

### Cropping margins

Large white borders make the music smaller. To trim them:

1. In edit mode click the crop icon.
2. Drag the four handles to the edges of the music. The greyed area will be hidden.
3. Click **Apply to all pages**, or **This page only** for a page that is laid out differently. **Reset** removes the crop.

Cropping only changes the view; annotations and jump links stay in the right place.

## Jump links

A jump link turns a repeat, *D.S.*, *D.C.* or *To Coda* into a button: tap it during performance and Stage jumps to the right place, then a **Return** button brings you back. You set each link up once; Stage does not detect these markings by itself.

### Creating a jump link

1. Open the score and go to the page with the marking (for example *D.S. al Coda*).
2. Tap the middle, click **Annotate**, and pick the **Jump link** tool (chain icon).
3. Drag a box over the marking. A banner asks you to choose the destination.
4. Turn to the destination page with the ‹ › buttons and tap the spot where you want to land (for example the segno). The link is saved.
5. Click **Done**.

The destination must be in the same score. To cancel while choosing, click **Cancel** in the banner or press Esc.

### Using it while playing

The link shows as a faint dashed box. Tap it: Stage jumps to the destination page and a **Return** button appears in the bottom-left corner. Tap **Return** to go back to where you jumped from. Jumps can be nested (D.S., then *To Coda*): Return then walks back one jump at a time and shows how many are waiting.

To hide the boxes but keep them working, turn off **Show jump link hotspots** in the display options or in Settings.

### Deleting a jump link

1. Go to the page where the link's box is, tap the middle and click **Annotate**.
2. Pick the **Jump link** tool and tap the box. It is highlighted, and a dashed line shows where it lands.
3. Click **Delete** in the banner at the top, then **Done**.

Undo (Ctrl+Z) brings a deleted link back while you are still in edit mode.

## Pedals and hands-free turning

### Bluetooth page-turner pedals

Most pedals pretend to be a keyboard and send a key such as → or Page Down. Pair the pedal with Windows first (Settings → Bluetooth & devices). Many work with Stage straight away, because the common keys are already mapped.

If your pedal does nothing, teach Stage its keys:

1. Open **Settings → Page-turner pedal & keys**.
2. Next to **Next page**, click **Learn**, then press the pedal you want for forward. Stage shows *Learned: …*.
3. Do the same for **Previous page**.

A key can belong to only one direction; learning it for one removes it from the other. Remove a key with the × on its chip; **Restore default keys** goes back to the original set. Holding a pedal down turns only one page.

### Tap zones and swipes

In **Settings → Touch & gestures** you can turn off **Tap zones** (then a tap anywhere only shows the controls) and **Swipe to turn**, for example if you turn pages by accident while playing. The same section has the pen-only setting for annotating: *Auto*, *On* or *Off*.

### Face-gesture turning (experimental)

Stage can turn pages when you move your head or mouth, using the front camera. Face tracking runs entirely on your computer; no image is stored or sent anywhere. While it runs, a red **Camera on** badge is shown in the reader.

| Gesture | Next page | Previous page |
| --- | --- | --- |
| Head turn | Turn head right | Turn head left |
| Nod | Nod down | Tilt head up |
| Mouth | Open mouth | Pucker lips |

Setting it up in **Settings → Face-gesture turning**:

1. Choose the gesture.
2. Click **Test gestures** and allow the camera. Look at the screen for a moment while Stage learns your neutral position, then try the gesture; each detected turn is listed below.
3. Adjust **Sensitivity** (higher = smaller movement needed) and **Cooldown** (minimum time between two turns). If forward and back are the wrong way round, switch on **Swap directions**. **Recalibrate** resets the neutral position.
4. Switch on **Enable in the reader**, or turn it on from the reader's display options.

Face gestures pause while you annotate. They work best with even, front-facing light.

## Backup and restore

Your whole library lives only on this computer, so make a backup regularly, and always before a concert season or a new computer. A backup is one .zip file with all PDFs, score details, setlists, annotations, layers and jump links.

### Making a backup

1. Go to **Settings → Library backup** and click **Export backup** (or File → Export backup, Ctrl+S).
2. Choose where to save the file, e.g. a USB stick or a cloud folder. It is named *Stage-Backup-&lt;date&gt;.zip*. In the Android app, the share sheet opens instead: save the file to *Files* or Google Drive, or send it, e.g. by email.

### Restoring a backup

1. Click **Import backup…** in Settings (or File → Import backup), or drag the .zip file onto the Stage window.
2. Choose how to restore:
    - **Merge instead** adds the backup's scores and setlists to your current library; items that exist in both are updated from the backup.
    - **Replace library** deletes your current library first and restores the backup exactly, including your settings. This cannot be undone.

This is also how you move your library to another computer: export on the old one, install Stage on the new one, import there.

### Where your data is stored

Stage keeps everything in its own data folder under your Windows user profile (*%APPDATA%\\Stage*). Uninstalling Stage leaves this folder in place, so reinstalling keeps your library. Don't edit or copy files there by hand; use backups instead. The old Notenapp folder is not touched by Stage.

## Keyboard shortcuts

| Where | Key | Action |
| --- | --- | --- |
| Reader | →, ↓, Page Down, Space | Next page (or half page) |
| Reader | ←, ↑, Page Up | Previous page |
| Reader | Esc | Close panel → cancel link → leave edit mode → leave reader |
| Edit mode | Ctrl+Z | Undo |
| Edit mode | Ctrl+Y or Ctrl+Shift+Z | Redo |
| Text annotation | Enter / Shift+Enter / Esc | Place text / new line / cancel |
| Anywhere | F1 | Open this manual |
| Anywhere | Ctrl+O | Import PDFs |
| Anywhere | Ctrl+S | Export backup |
| Anywhere | Ctrl+1 / Ctrl+2 / Ctrl+, | Library / Setlists / Settings |
| Anywhere | F11 | Full screen window |
| Anywhere | Ctrl+plus / Ctrl+minus / Ctrl+0 | Zoom the interface in / out / reset |

The page-turn keys are the defaults; change them under **Settings → Page-turner pedal & keys**.

## Troubleshooting

| Problem | What to do |
| --- | --- |
| Windows warns about an unknown app when installing | The installer isn't signed. Click **More info → Run anyway**. |
| A PDF is rejected on import | The file isn't a real PDF (or is damaged). Open it in a PDF viewer and save or print it again as PDF. |
| The pedal does nothing | Check it is paired and charged, then teach its keys with **Learn** (Settings → Page-turner pedal & keys). Test by pressing it in the Learn box. |
| A tap opens the controls instead of turning | Tap further left or right: only the outer thirds turn. Check that **Tap zones** is on in Settings. |
| Pages turn by accident while playing | Turn off **Swipe to turn**, or **Tap zones**, and use a pedal or the keyboard. |
| My finger draws instead of turning pages | Switch the toolbar button to **Pen only**, or set pen-only to **On** in Settings. |
| I can't draw at all | You must be in edit mode (**Annotate**). With pen-only on, only a pen draws, not a finger or mouse-like touch. |
| Annotations disappeared | A layer may be hidden: open **Annotate → Layers** and click its eye icon. |
| I can't find a jump link to delete it | Go to the page where the link *starts* (the box), not where it lands. Use the **Jump link** tool to select it. |
| The music is small with wide white borders | Crop the margins (**Annotate →** crop icon). |
| The screen turns off during a concert | Turn on **Keep screen awake** in the display options. |
| Face gestures don't react | Allow the camera, use **Test gestures**, look straight at the screen during calibration, raise **Sensitivity**, improve the lighting. |
| Face gestures turn the wrong way | Switch on **Swap directions**. |
| Pages turn twice with face gestures | Increase **Cooldown**. |
| The Notenapp import banner doesn't appear | It only shows if an old Notenapp library exists and hasn't been imported or dismissed before. |
| I deleted something by mistake | Annotations: Ctrl+Z while still in edit mode. Scores: only a backup can bring them back (**Import backup → Merge**). |
