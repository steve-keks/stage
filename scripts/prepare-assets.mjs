// Copies runtime assets that must be available offline into public/:
//  - pdf.js character maps + standard fonts (for PDFs without embedded fonts)
//  - MediaPipe wasm runtime (face-gesture page turning)
//  - MediaPipe face landmarker model (downloaded once from Google's official model bucket)
//  - app icons rendered from build/icon.png
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const pub = path.join(root, 'public');
const nm = path.join(root, 'node_modules');

function copyDir(src, dest) {
  if (fs.existsSync(dest)) return;
  fs.cpSync(src, dest, { recursive: true });
  console.log('copied', path.relative(root, dest));
}

copyDir(path.join(nm, 'pdfjs-dist', 'cmaps'), path.join(pub, 'pdfjs', 'cmaps'));
copyDir(path.join(nm, 'pdfjs-dist', 'standard_fonts'), path.join(pub, 'pdfjs', 'standard_fonts'));
copyDir(path.join(nm, '@mediapipe', 'tasks-vision', 'wasm'), path.join(pub, 'mediapipe', 'wasm'));

fs.mkdirSync(path.join(pub, 'icons'), { recursive: true });
for (const size of [192, 512]) {
  const src = path.join(root, 'build', `icon-${size}.png`);
  const fallback = path.join(root, 'build', 'icon.png');
  const dest = path.join(pub, 'icons', `icon-${size}.png`);
  if (!fs.existsSync(dest)) fs.copyFileSync(fs.existsSync(src) ? src : fallback, dest);
}
if (!fs.existsSync(path.join(pub, 'favicon.png'))) {
  fs.copyFileSync(path.join(root, 'build', 'icon.png'), path.join(pub, 'favicon.png'));
}

const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
const modelPath = path.join(pub, 'models', 'face_landmarker.task');
if (!fs.existsSync(modelPath)) {
  fs.mkdirSync(path.dirname(modelPath), { recursive: true });
  try {
    const res = await fetch(MODEL_URL);
    if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
    fs.writeFileSync(modelPath, Buffer.from(await res.arrayBuffer()));
    console.log('downloaded face landmarker model');
  } catch (err) {
    console.warn(`! could not download face model (${err.message}); face-gesture turning will be unavailable`);
  }
}
