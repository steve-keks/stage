import * as pdfjsLib from '/pdfjs/pdf.mjs';
pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdfjs/pdf.worker.mjs';

const $ = (sel, root = document) => root.querySelector(sel);
const main = $('#main');

// ---------- helpers ----------
const api = {
  async get(url) { const r = await fetch(url); if (!r.ok) throw new Error(r.statusText); return r.json(); },
  async send(method, url, body) {
    const r = await fetch(url, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!r.ok) throw new Error(r.statusText);
    return r.status === 204 ? null : r.json();
  },
};

function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (v === true) el.setAttribute(k, '');
    else if (v !== false && v != null) el.setAttribute(k, v);
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

// In-app replacement for confirm()/alert() (native ones steal keyboard focus in Electron on Windows)
function confirmDialog(message, { ok = 'OK', cancel = 'Cancel', danger = false } = {}) {
  return new Promise((resolve) => {
    const dlg = h('dialog', { class: 'dialog' },
      h('p', {}, message),
      h('div', { class: 'row', style: 'justify-content:flex-end' },
        cancel ? h('button', { onclick: () => dlg.close('cancel') }, cancel) : null,
        h('button', { class: danger ? 'btn-primary btn-danger-fill' : 'btn-primary', onclick: () => dlg.close('ok') }, ok)));
    dlg.addEventListener('close', () => { dlg.remove(); resolve(dlg.returnValue === 'ok'); });
    document.body.append(dlg);
    dlg.showModal();
    dlg.querySelector('.btn-primary').focus();
  });
}

const fmtDate =(d) => (d ? new Date(d + 'T00:00').toLocaleDateString(undefined, { dateStyle: 'medium' }) : '');

// ---------- router ----------
async function route() {
  const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  const [view, ...rest] = parts;

  if (view === 'play') {
    // #/play/concert/<id>/<index>  or  #/play/piece/<id>
    await openViewer(rest[0], rest[1], Number(rest[2]) || 0);
    return;
  }
  closeViewer(false);

  document.querySelectorAll('[data-nav]').forEach((a) =>
    a.classList.toggle('active', a.dataset.nav === (view === 'concert' ? 'concerts' : view || 'library')));

  if (view === 'concerts') return renderConcerts();
  if (view === 'concert' && rest[0]) return renderConcertEditor(rest[0]);
  return renderLibrary();
}
window.addEventListener('hashchange', route);

// =====================================================================
// Library
// =====================================================================
async function renderLibrary() {
  const pieces = await api.get('/api/pieces');
  let filter = '';

  const fileInput = h('input', { type: 'file', accept: 'application/pdf,.pdf', multiple: true, hidden: true,
    onchange: () => uploadFiles(fileInput.files) });

  const drop = h('div', { class: 'dropzone', onclick: () => fileInput.click() },
    h('div', {}, h('strong', {}, 'Drop PDF sheets here'), ' or click to choose files'),
    h('div', { class: 'muted', style: 'margin-top:4px;font-size:.9rem' }, 'Multiple files at once are fine'));
  drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); uploadFiles(e.dataTransfer.files); });

  async function uploadFiles(files) {
    const pdfs = [...files].filter((f) => f.name.toLowerCase().endsWith('.pdf'));
    if (!pdfs.length) return;
    const fd = new FormData();
    pdfs.forEach((f) => fd.append('files', f));
    drop.firstChild.textContent = `Uploading ${pdfs.length} file(s)…`;
    await fetch('/api/pieces', { method: 'POST', body: fd });
    renderLibrary();
  }

  const list = h('div', { class: 'list' });
  const search = h('input', { type: 'search', placeholder: 'Search title or composer…', style: 'min-width:260px',
    oninput: () => { filter = search.value.toLowerCase(); draw(); } });

  function draw() {
    list.replaceChildren();
    const shown = pieces.filter((p) => (p.title + ' ' + p.composer).toLowerCase().includes(filter));
    if (!shown.length) {
      list.append(h('div', { class: 'empty' }, pieces.length ? 'No matches.' : 'No sheets uploaded yet.'));
      return;
    }
    for (const p of shown) list.append(pieceRow(p));
  }

  function pieceRow(p) {
    const row = h('div', { class: 'item' });
    const showView = () => {
      row.replaceChildren(
        h('div', { class: 'grow' },
          h('div', { class: 'title' }, p.title),
          h('div', { class: 'sub' }, p.composer || '—')),
        h('a', { class: 'btn btn-primary', href: `#/play/piece/${p.id}` }, '▶ View'),
        h('button', { class: 'btn-icon', title: 'Edit', onclick: showEdit }, '✎'),
        h('button', { class: 'btn-icon btn-danger', title: 'Delete', onclick: async () => {
          if (!await confirmDialog(`Delete "${p.title}"? It will also be removed from all concerts.`, { ok: 'Delete', danger: true })) return;
          await api.send('DELETE', `/api/pieces/${p.id}`);
          pieces.splice(pieces.indexOf(p), 1);
          draw();
        } }, '🗑'));
    };
    const showEdit = () => {
      const t = h('input', { type: 'text', class: 'inline', value: p.title, placeholder: 'Title' });
      const c = h('input', { type: 'text', class: 'inline', value: p.composer, placeholder: 'Composer / arranger' });
      const save = async () => {
        Object.assign(p, await api.send('PATCH', `/api/pieces/${p.id}`, { title: t.value, composer: c.value }));
        showView();
      };
      [t, c].forEach((i) => i.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') save();
        if (e.key === 'Escape') showView();
      }));
      row.replaceChildren(
        h('div', { class: 'grow', style: 'display:grid;gap:6px' }, t, c),
        h('button', { class: 'btn-primary', onclick: save }, 'Save'),
        h('button', { onclick: showView }, 'Cancel'));
      t.focus();
    };
    showView();
    return row;
  }

  main.replaceChildren(
    h('h1', {}, 'Library'),
    drop, fileInput,
    h('div', { class: 'row' }, search, h('span', { class: 'spacer' }),
      h('span', { class: 'muted' }, `${pieces.length} piece(s)`)),
    list);
  draw();
}

// =====================================================================
// Concerts overview
// =====================================================================
async function renderConcerts() {
  const concerts = await api.get('/api/concerts');
  const name = h('input', { type: 'text', placeholder: 'Concert name', required: true });
  const date = h('input', { type: 'date' });

  const form = h('form', { class: 'card row', onsubmit: async (e) => {
    e.preventDefault();
    if (!name.value.trim()) return name.focus();
    const c = await api.send('POST', '/api/concerts', { name: name.value, date: date.value });
    location.hash = `#/concert/${c.id}`;
  } }, name, date, h('button', { class: 'btn-primary', type: 'submit' }, '+ New concert'));

  const grid = h('div', { class: 'concert-grid' },
    concerts.length ? concerts.map((c) => h('div', { class: 'card concert-card' },
      h('h3', {}, c.name),
      h('div', { class: 'muted' }, [fmtDate(c.date), `${c.pieceIds.length} piece(s)`].filter(Boolean).join(' · ')),
      h('div', { class: 'row' },
        h('a', { class: 'btn btn-primary', href: `#/play/concert/${c.id}/0` }, '▶ Play'),
        h('a', { class: 'btn', href: `#/concert/${c.id}` }, '✎ Arrange'),
        h('span', { class: 'spacer' }),
        h('button', { class: 'btn-icon btn-danger', title: 'Delete concert', onclick: async () => {
          if (!await confirmDialog(`Delete concert "${c.name}"? The sheets stay in the library.`, { ok: 'Delete', danger: true })) return;
          await api.send('DELETE', `/api/concerts/${c.id}`);
          renderConcerts();
        } }, '🗑'))))
      : h('div', { class: 'empty' }, 'No concerts yet — create one above.'));

  main.replaceChildren(h('h1', {}, 'Concerts'), form, grid);
}

// =====================================================================
// Concert editor (arrange the setlist)
// =====================================================================
async function renderConcertEditor(id) {
  const [concert, pieces] = await Promise.all([api.get(`/api/concerts/${id}`), api.get('/api/pieces')]);
  const byId = new Map(pieces.map((p) => [p.id, p]));
  let filter = '';
  let saveTimer;

  const status = h('span', { class: 'muted' }, 'Saved');
  const save = () => {
    status.textContent = 'Saving…';
    clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
      await api.send('PUT', `/api/concerts/${id}`, concert);
      status.textContent = 'Saved';
    }, 300);
  };

  const nameIn = h('input', { type: 'text', value: concert.name, style: 'font-size:1.2rem;font-weight:600;min-width:280px',
    oninput: () => { concert.name = nameIn.value; save(); } });
  const dateIn = h('input', { type: 'date', value: concert.date,
    onchange: () => { concert.date = dateIn.value; save(); } });

  const setlist = h('div', { class: 'list setlist' });
  const picker = h('div', { class: 'list picker' });
  const count = h('span', { class: 'muted' });

  // --- setlist with drag & drop ---
  let dragFrom = null;
  function drawSetlist() {
    setlist.replaceChildren();
    count.textContent = `${concert.pieceIds.length} piece(s)`;
    if (!concert.pieceIds.length) {
      setlist.append(h('div', { class: 'empty' }, 'Add pieces from the library on the right →'));
    }
    concert.pieceIds.forEach((pid, i) => {
      const p = byId.get(pid);
      const move = (to) => {
        if (to < 0 || to >= concert.pieceIds.length) return;
        const [x] = concert.pieceIds.splice(i, 1);
        concert.pieceIds.splice(to, 0, x);
        drawSetlist(); save();
      };
      const row = h('div', { class: 'item', draggable: 'true' },
        h('span', { class: 'handle' }, '⠿'),
        h('span', { class: 'num' }, i + 1),
        h('div', { class: 'grow' },
          h('div', { class: 'title' }, p?.title ?? '(missing)'),
          p?.composer ? h('div', { class: 'sub' }, p.composer) : null),
        h('button', { class: 'btn-icon', title: 'Move up', onclick: () => move(i - 1) }, '↑'),
        h('button', { class: 'btn-icon', title: 'Move down', onclick: () => move(i + 1) }, '↓'),
        h('a', { class: 'btn btn-icon', title: 'Start viewer here', href: `#/play/concert/${id}/${i}` }, '▶'),
        h('button', { class: 'btn-icon btn-danger', title: 'Remove from concert', onclick: () => {
          concert.pieceIds.splice(i, 1); drawSetlist(); drawPicker(); save();
        } }, '✕'));

      row.addEventListener('dragstart', (e) => { dragFrom = i; row.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; });
      row.addEventListener('dragend', () => { dragFrom = null; row.classList.remove('dragging'); });
      row.addEventListener('dragover', (e) => {
        if (dragFrom === null) return;
        e.preventDefault();
        const after = e.offsetY > row.offsetHeight / 2;
        row.classList.toggle('drop-after', after);
        row.classList.toggle('drop-before', !after);
      });
      row.addEventListener('dragleave', () => row.classList.remove('drop-before', 'drop-after'));
      row.addEventListener('drop', (e) => {
        e.preventDefault();
        if (dragFrom === null) return;
        const after = row.classList.contains('drop-after');
        let to = i + (after ? 1 : 0);
        const [x] = concert.pieceIds.splice(dragFrom, 1);
        if (dragFrom < to) to--;
        concert.pieceIds.splice(to, 0, x);
        drawSetlist(); save();
      });
      setlist.append(row);
    });
  }

  // --- library picker ---
  const search = h('input', { type: 'search', placeholder: 'Search library…', style: 'width:100%',
    oninput: () => { filter = search.value.toLowerCase(); drawPicker(); } });
  function drawPicker() {
    picker.replaceChildren();
    const shown = pieces.filter((p) => (p.title + ' ' + p.composer).toLowerCase().includes(filter));
    if (!shown.length) picker.append(h('div', { class: 'empty' }, pieces.length ? 'No matches.' : 'Library is empty — upload sheets first.'));
    for (const p of shown) {
      const inSet = concert.pieceIds.includes(p.id);
      picker.append(h('div', { class: 'item' },
        h('div', { class: 'grow' },
          h('div', { class: 'title' }, p.title),
          h('div', { class: 'sub' }, [p.composer, inSet ? '✓ in concert' : ''].filter(Boolean).join(' · ') || '—')),
        h('button', { class: inSet ? '' : 'btn-primary', onclick: () => {
          concert.pieceIds.push(p.id); drawSetlist(); drawPicker(); save();
        } }, '+ Add')));
    }
  }

  main.replaceChildren(
    h('div', { class: 'row' }, h('a', { href: '#/concerts' }, '← Concerts')),
    h('div', { class: 'row', style: 'margin-top:12px' }, nameIn, dateIn, h('span', { class: 'spacer' }), status,
      h('a', { class: 'btn btn-primary', href: `#/play/concert/${id}/0` }, '▶ Play concert')),
    h('div', { class: 'editor' },
      h('section', {}, h('div', { class: 'row' }, h('h2', {}, 'Running order'), h('span', { class: 'spacer' }), count), setlist),
      h('section', {}, h('h2', {}, 'Library'), search, picker)));
  drawSetlist();
  drawPicker();
}

// =====================================================================
// Viewer
// =====================================================================
const V = {
  el: $('#viewer'), bar: $('#viewerBar'), stage: $('#vStage'),
  title: $('#vTitle'), meta: $('#vMeta'), jump: $('#vJump'),
  hint: $('#vHint'), toast: $('#vToast'),
  queue: [],          // [{id, title, composer}]
  concert: null,      // concert object or null (single piece)
  index: 0,           // position in queue
  page: 1,            // first page shown
  doc: null,
  docs: new Map(),    // id -> Promise<PDFDocumentProxy>
  renderToken: 0,
  returnHash: '#/library',
};

let twoUpPref = localStorage.getItem('twoUp'); // 'auto' | 'on' | 'off'
if (!twoUpPref) twoUpPref = 'auto';
const isTwoUp = () => twoUpPref === 'on' || (twoUpPref === 'auto' && innerWidth > innerHeight * 1.15);
const step = () => (isTwoUp() ? 2 : 1);

function loadDoc(id) {
  if (!V.docs.has(id)) V.docs.set(id, pdfjsLib.getDocument(`/files/${id}`).promise);
  return V.docs.get(id);
}

async function openViewer(kind, id, index) {
  const pieces = await api.get('/api/pieces');
  const byId = new Map(pieces.map((p) => [p.id, p]));
  if (kind === 'concert') {
    V.concert = await api.get(`/api/concerts/${id}`);
    V.queue = V.concert.pieceIds.map((pid) => byId.get(pid)).filter(Boolean);
    V.returnHash = `#/concert/${id}`;
  } else {
    V.concert = null;
    V.queue = [byId.get(id)].filter(Boolean);
    V.returnHash = '#/library';
  }
  if (!V.queue.length) {
    await confirmDialog('Nothing to show — this concert has no pieces yet.', { cancel: null });
    location.hash = V.returnHash;
    return;
  }

  V.jump.replaceChildren(...V.queue.map((p, i) => h('option', { value: i }, `${i + 1}. ${p.title}`)));
  V.jump.hidden = V.queue.length < 2;
  $('#vPrevPiece').hidden = $('#vNextPiece').hidden = V.queue.length < 2;

  V.el.hidden = false;
  document.body.style.overflow = 'hidden';
  await goToPiece(Math.min(Math.max(index, 0), V.queue.length - 1), 1);
  showBar();
}

function closeViewer(navigate = true) {
  if (V.el.hidden) return;
  V.el.hidden = true;
  document.body.style.overflow = '';
  V.stage.replaceChildren();
  V.docs.forEach((p) => p.then((d) => d.destroy()).catch(() => {}));
  V.docs.clear();
  if (document.fullscreenElement) document.exitFullscreen();
  if (navigate) location.hash = V.returnHash;
}

async function goToPiece(index, page /* number | 'last' */) {
  V.index = index;
  const piece = V.queue[index];
  V.doc = await loadDoc(piece.id);
  const n = V.doc.numPages;
  V.page = page === 'last' ? 1 + Math.floor((n - 1) / step()) * step() : page;
  V.jump.value = String(index);
  if (V.concert) history.replaceState(null, '', `#/play/concert/${V.concert.id}/${index}`);
  // prefetch neighbours so flipping to the next piece is instant
  if (V.queue[index + 1]) loadDoc(V.queue[index + 1].id);
  if (V.queue[index - 1]) loadDoc(V.queue[index - 1].id);
  await render();
}

async function render() {
  const token = ++V.renderToken;
  const doc = V.doc;
  const piece = V.queue[V.index];
  const n = doc.numPages;
  const pages = [V.page];
  if (isTwoUp() && V.page + 1 <= n) pages.push(V.page + 1);

  // header
  V.title.textContent = piece.title;
  const pageTxt = pages.length > 1 ? `pp. ${pages[0]}–${pages[1]} / ${n}` : `p. ${pages[0]} / ${n}`;
  V.meta.textContent = [
    V.queue.length > 1 ? `Piece ${V.index + 1} of ${V.queue.length}` : null,
    piece.composer || null,
    pageTxt,
  ].filter(Boolean).join(' · ');

  // "next up" hint on the last page of a piece
  const onLast = pages[pages.length - 1] >= n;
  const next = V.queue[V.index + 1];
  V.hint.textContent = onLast ? (next ? `Next: ${next.title} →` : (V.queue.length > 1 ? 'End of concert' : '')) : '';

  // render pages
  const stageW = V.stage.clientWidth - 8;
  const stageH = V.stage.clientHeight - 8;
  const dpr = window.devicePixelRatio || 1;
  const pageObjs = await Promise.all(pages.map((p) => doc.getPage(p)));
  if (token !== V.renderToken) return;

  const base = pageObjs.map((p) => p.getViewport({ scale: 1 }));
  const totalW = base.reduce((s, v) => s + v.width, 0) + (base.length - 1) * 4;
  const maxH = Math.max(...base.map((v) => v.height));
  const scale = Math.min(stageW / totalW, stageH / maxH);

  const canvases = await Promise.all(pageObjs.map(async (p) => {
    const vp = p.getViewport({ scale: scale * dpr });
    const c = document.createElement('canvas');
    c.width = Math.floor(vp.width);
    c.height = Math.floor(vp.height);
    c.style.width = `${Math.floor(vp.width / dpr)}px`;
    c.style.height = `${Math.floor(vp.height / dpr)}px`;
    await p.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
    return c;
  }));
  if (token !== V.renderToken) return;
  V.stage.replaceChildren(...canvases);
}

async function next() {
  const n = V.doc.numPages;
  if (V.page + step() <= n) { V.page += step(); return render(); }
  if (V.index < V.queue.length - 1) {
    await goToPiece(V.index + 1, 1);
    toast(`${V.index + 1}. ${V.queue[V.index].title}`);
  } else {
    toast(V.queue.length > 1 ? 'End of concert' : 'Last page');
  }
}

async function prev() {
  if (V.page > 1) { V.page = Math.max(1, V.page - step()); return render(); }
  if (V.index > 0) {
    await goToPiece(V.index - 1, 'last');
    toast(`${V.index + 1}. ${V.queue[V.index].title}`);
  } else {
    toast('First page');
  }
}

let toastTimer;
function toast(msg) {
  V.toast.textContent = msg;
  V.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => V.toast.classList.remove('show'), 1200);
}

let barTimer;
function showBar() {
  V.bar.classList.remove('hidden');
  clearTimeout(barTimer);
  barTimer = setTimeout(() => {
    if (!V.bar.matches(':hover') && document.activeElement !== V.jump) V.bar.classList.add('hidden');
  }, 3000);
}

function updateTwoUpButton() {
  $('#vTwoUp').textContent = { auto: '▯▯ auto', on: '▯▯', off: '▯' }[twoUpPref];
}
updateTwoUpButton();

// controls
$('#vClose').onclick = () => closeViewer();
$('#vPrevPiece').onclick = () => V.index > 0 && goToPiece(V.index - 1, 1);
$('#vNextPiece').onclick = () => V.index < V.queue.length - 1 && goToPiece(V.index + 1, 1);
V.jump.onchange = () => { goToPiece(Number(V.jump.value), 1); V.jump.blur(); };
$('#vTwoUp').onclick = () => {
  twoUpPref = { auto: 'on', on: 'off', off: 'auto' }[twoUpPref];
  localStorage.setItem('twoUp', twoUpPref);
  updateTwoUpButton();
  if (isTwoUp() && V.page % 2 === 0) V.page--; // keep spreads aligned 1-2, 3-4, …
  render();
};
$('#vFull').onclick = () => (document.fullscreenElement ? document.exitFullscreen() : V.el.requestFullscreen());

// tap / click zones: left third = back, right two thirds = forward, top strip = show toolbar
V.stage.addEventListener('click', (e) => {
  const r = V.stage.getBoundingClientRect();
  const x = (e.clientX - r.left) / r.width;
  if (e.clientY - r.top < 60) return showBar();
  if (x < 1 / 3) prev(); else next();
});
V.el.addEventListener('mousemove', (e) => { if (e.clientY < 80) showBar(); });

// swipe
let touchX = null;
V.stage.addEventListener('touchstart', (e) => { touchX = e.touches[0].clientX; }, { passive: true });
V.stage.addEventListener('touchend', (e) => {
  if (touchX === null) return;
  const dx = e.changedTouches[0].clientX - touchX;
  touchX = null;
  if (Math.abs(dx) > 50) { e.preventDefault(); dx < 0 ? next() : prev(); }
});

// keyboard (also works with Bluetooth page-turner pedals, which send arrow / PageUp / PageDown keys)
document.addEventListener('keydown', (e) => {
  if (V.el.hidden || e.target === V.jump) return;
  const k = e.key;
  if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'].includes(k)) { e.preventDefault(); next(); }
  else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(k)) { e.preventDefault(); prev(); }
  else if (k === 'Escape' && !document.fullscreenElement) closeViewer();
  else if (k === 'f' || k === 'F') $('#vFull').click();
  else if (k === 't' || k === 'T') $('#vTwoUp').click();
  else if (k === 'Home') goToPiece(V.index, 1);
});

let resizeTimer;
window.addEventListener('resize', () => {
  if (V.el.hidden) return;
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    if (isTwoUp() && V.page % 2 === 0) V.page--;
    render();
  }, 150);
});

route();
