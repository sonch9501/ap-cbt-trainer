// pdf.js ラッパー
import * as pdfjsLib from '../vendor/pdfjs/pdf.min.js';

const base = new URL('../vendor/pdfjs/', import.meta.url).href;
pdfjsLib.GlobalWorkerOptions.workerSrc = base + 'pdf.worker.min.js';

const cache = new Map();

// CMap・標準フォントは JSON（base64）にまとめて配信（.bcmap/.pfb を配信できない環境向け）
const jsonCache = {};
function loadJSON(name) {
  return (jsonCache[name] ||= fetch(base + name).then((r) => { if (!r.ok) throw new Error(name + ' ' + r.status); return r.json(); }));
}
function b64(s) { const bin = atob(s); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; }
class JsonCMapReaderFactory {
  constructor() {}
  async fetch({ name }) {
    const all = await loadJSON('cmaps.json');
    if (!all[name]) throw new Error('CMap not found: ' + name);
    return { cMapData: b64(all[name]), isCompressed: true };
  }
}
class JsonStandardFontDataFactory {
  constructor() {}
  async fetch({ filename }) {
    const all = await loadJSON('standard_fonts.json');
    if (!all[filename]) throw new Error('Font not found: ' + filename);
    return b64(all[filename]);
  }
}

export function openPdf(key, bytes) {
  if (key && cache.has(key)) return cache.get(key);
  const p = pdfjsLib.getDocument({
    data: bytes.slice(),
    cMapUrl: base + 'cmaps/',
    cMapPacked: true,
    standardFontDataUrl: base + 'standard_fonts/',
    CMapReaderFactory: JsonCMapReaderFactory,
    StandardFontDataFactory: JsonStandardFontDataFactory,
    useWorkerFetch: false,
    isEvalSupported: false,
  }).promise;
  if (key) cache.set(key, p);
  p.catch(() => cache.delete(key));
  return p;
}

export async function pageTexts(doc, onProgress) {
  const out = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const pg = await doc.getPage(i);
    const tc = await pg.getTextContent();
    let s = '';
    let lastY = null;
    for (const it of tc.items) {
      const y = it.transform ? Math.round(it.transform[5]) : null;
      if (lastY != null && y != null && Math.abs(y - lastY) > 4 && !s.endsWith('\n')) s += '\n';
      s += it.str;
      if (it.hasEOL) s += '\n';
      else if (it.str && !/\s$/.test(it.str)) s += ' ';
      lastY = y;
    }
    out.push(s);
    onProgress && onProgress(i, doc.numPages);
  }
  return out;
}

export async function pageAspect(doc, n) {
  const pg = await doc.getPage(n);
  const v = pg.getViewport({ scale: 1 });
  return v.height / v.width;
}

// canvasにページを描画（cssWidth: 表示幅px）
export async function renderPage(doc, n, canvas, cssWidth) {
  if (canvas._task) { try { canvas._task.cancel(); } catch {} }
  const pg = await doc.getPage(n);
  const vp1 = pg.getViewport({ scale: 1 });
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const scale = (cssWidth / vp1.width) * dpr;
  const vp = pg.getViewport({ scale });
  const off = document.createElement('canvas');
  off.width = Math.floor(vp.width);
  off.height = Math.floor(vp.height);
  const task = pg.render({ canvasContext: off.getContext('2d'), viewport: vp });
  canvas._task = task;
  try {
    await task.promise;
  } catch (e) {
    if (e && e.name === 'RenderingCancelledException') return false;
    throw e;
  }
  canvas.width = off.width;
  canvas.height = off.height;
  canvas.getContext('2d').drawImage(off, 0, 0);
  canvas.style.width = cssWidth + 'px';
  canvas.style.height = off.height / dpr + 'px';
  canvas._task = null;
  return true;
}
