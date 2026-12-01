import express from 'express';
import multer from 'multer';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * Starts the Notenapp HTTP server.
 * @param {{ port?: number, host?: string, dataDir?: string }} opts
 * @returns {Promise<{ server: import('node:http').Server, url: string }>}
 */
export function startServer({ port = 3000, host = '127.0.0.1', dataDir = path.join(__dirname, 'data') } = {}) {
const DATA_DIR = dataDir;
const PDF_DIR = path.join(DATA_DIR, 'pdfs');
const DB_FILE = path.join(DATA_DIR, 'library.json');

fs.mkdirSync(PDF_DIR, { recursive: true });

// ---------- tiny JSON "database" ----------
function loadDb() {
  try {
    return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
  } catch {
    return { pieces: [], concerts: [] };
  }
}
let db = loadDb();
function saveDb() {
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
  fs.renameSync(tmp, DB_FILE);
}
const newId = () => crypto.randomUUID();

// ---------- app ----------
const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
app.use('/pdfjs', express.static(path.join(__dirname, 'node_modules', 'pdfjs-dist', 'build')));

const upload = multer({
  storage: multer.diskStorage({
    destination: PDF_DIR,
    filename: (_req, _file, cb) => cb(null, newId() + '.pdf'),
  }),
  fileFilter: (_req, file, cb) => {
    const ok = file.mimetype === 'application/pdf' || file.originalname.toLowerCase().endsWith('.pdf');
    cb(null, ok);
  },
});

// ----- pieces -----
app.get('/api/pieces', (_req, res) => {
  res.json([...db.pieces].sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' })));
});

app.post('/api/pieces', upload.array('files'), (req, res) => {
  const added = (req.files || []).map((f) => {
    // multer gives latin1-decoded names; fix umlauts etc.
    const original = Buffer.from(f.originalname, 'latin1').toString('utf8');
    const piece = {
      id: path.basename(f.filename, '.pdf'),
      title: original.replace(/\.pdf$/i, '').replace(/[_]+/g, ' ').trim(),
      composer: '',
      filename: f.filename,
      originalName: original,
      uploadedAt: new Date().toISOString(),
    };
    db.pieces.push(piece);
    return piece;
  });
  saveDb();
  res.status(201).json(added);
});

app.patch('/api/pieces/:id', (req, res) => {
  const piece = db.pieces.find((p) => p.id === req.params.id);
  if (!piece) return res.status(404).json({ error: 'not found' });
  for (const key of ['title', 'composer']) {
    if (typeof req.body[key] === 'string') piece[key] = req.body[key].trim();
  }
  saveDb();
  res.json(piece);
});

app.delete('/api/pieces/:id', (req, res) => {
  const idx = db.pieces.findIndex((p) => p.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'not found' });
  const [piece] = db.pieces.splice(idx, 1);
  fs.rm(path.join(PDF_DIR, piece.filename), { force: true }, () => {});
  for (const c of db.concerts) c.pieceIds = c.pieceIds.filter((id) => id !== piece.id);
  saveDb();
  res.status(204).end();
});

app.get('/files/:id', (req, res) => {
  const piece = db.pieces.find((p) => p.id === req.params.id);
  if (!piece) return res.status(404).end();
  res.sendFile(path.join(PDF_DIR, piece.filename));
});

// ----- concerts -----
app.get('/api/concerts', (_req, res) => {
  res.json([...db.concerts].sort((a, b) => (b.date || '').localeCompare(a.date || '')));
});

app.get('/api/concerts/:id', (req, res) => {
  const concert = db.concerts.find((c) => c.id === req.params.id);
  if (!concert) return res.status(404).json({ error: 'not found' });
  res.json(concert);
});

app.post('/api/concerts', (req, res) => {
  const concert = {
    id: newId(),
    name: (req.body.name || 'New concert').trim(),
    date: req.body.date || '',
    pieceIds: [],
  };
  db.concerts.push(concert);
  saveDb();
  res.status(201).json(concert);
});

app.put('/api/concerts/:id', (req, res) => {
  const concert = db.concerts.find((c) => c.id === req.params.id);
  if (!concert) return res.status(404).json({ error: 'not found' });
  if (typeof req.body.name === 'string') concert.name = req.body.name.trim();
  if (typeof req.body.date === 'string') concert.date = req.body.date;
  if (Array.isArray(req.body.pieceIds)) {
    const known = new Set(db.pieces.map((p) => p.id));
    concert.pieceIds = req.body.pieceIds.filter((id) => known.has(id));
  }
  saveDb();
  res.json(concert);
});

app.delete('/api/concerts/:id', (req, res) => {
  db.concerts = db.concerts.filter((c) => c.id !== req.params.id);
  saveDb();
  res.status(204).end();
});

return new Promise((resolve, reject) => {
  const server = app.listen(port, host, () => {
    resolve({ server, url: `http://${host}:${server.address().port}` });
  });
  server.on('error', reject);
});
}

// Run standalone with `node server.js`
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { url } = await startServer({ port: Number(process.env.PORT) || 3000, host: 'localhost' });
  console.log(`Notenapp running at ${url}`);
}
