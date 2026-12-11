// 汎用ユーティリティ
export function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'html') el.innerHTML = v;
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.append(c.nodeType ? c : String(c));
  }
  return el;
}

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export function fmtTime(sec) {
  sec = Math.max(0, Math.floor(sec));
  const hh = Math.floor(sec / 3600), mm = Math.floor((sec % 3600) / 60), ss = sec % 60;
  const p = (n) => String(n).padStart(2, '0');
  return hh > 0 ? `${hh}:${p(mm)}:${p(ss)}` : `${p(mm)}:${p(ss)}`;
}

export function fmtDate(ts) {
  const d = new Date(ts);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}/${p(d.getMonth() + 1)}/${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

// 全角英数→半角、波ダッシュ統一など
export function normalize(s) {
  return String(s ?? '')
    .replace(/[！-～]/g, (c) => (c === '～' ? c : String.fromCharCode(c.charCodeAt(0) - 0xfee0)))
    .replace(/[~〜]/g, '～')
    .replace(/　/g, ' ');
}
export const squash = (s) => normalize(s).replace(/[ \t　]/g, '');

// ---- モーダル ----
export function dialog({ title, body, buttons = [{ label: 'OK', value: true }], cls = '' }) {
  return new Promise((resolve) => {
    const ov = h('div', { class: 'modal-ov' });
    const close = (v) => { ov.remove(); resolve(v); };
    const box = h('div', { class: 'modal ' + cls },
      title ? h('div', { class: 'modal-title' }, title) : null,
      h('div', { class: 'modal-body' }, body),
      h('div', { class: 'modal-btns' },
        buttons.map((b) => h('button', { class: 'btn ' + (b.cls || ''), onclick: () => close(b.value) }, b.label))));
    ov.append(box);
    document.body.append(ov);
    const first = box.querySelector('.modal-btns .btn');
    first && first.focus();
  });
}
export const alertBox = (msg, title = '確認') => dialog({ title, body: msg, buttons: [{ label: 'OK', value: true, cls: 'primary' }] });
export const confirmBox = (msg, title = '確認', yes = 'はい', no = 'いいえ') =>
  dialog({ title, body: msg, buttons: [{ label: yes, value: true, cls: 'primary' }, { label: no, value: false }] });

export function toast(msg, ms = 2200) {
  const t = h('div', { class: 'toast' }, msg);
  document.body.append(t);
  setTimeout(() => t.classList.add('show'), 10);
  setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 300); }, ms);
}

// ---- フローティングウィンドウ（メモ・電卓・別画面） ----
export function floatWin({ title, cls = '', x = 120, y = 90, w = 420, hgt = 320, tools = [], onClose, resizable = true }) {
  const bodyEl = h('div', { class: 'fwin-body' });
  const closeBtn = h('button', { class: 'fwin-x', title: '閉じる' }, '×');
  const bar = h('div', { class: 'fwin-bar' }, h('span', { class: 'fwin-title' }, title), h('div', { class: 'fwin-tools' }, tools), closeBtn);
  const el = h('div', { class: 'fwin ' + cls + (resizable ? ' resizable' : ''), style: { left: x + 'px', top: y + 'px', width: w + 'px', height: hgt ? hgt + 'px' : 'auto' } }, bar, bodyEl);
  el.style.display = 'none';
  document.body.append(el);
  let dragging = null;
  bar.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button,input,select,label')) return;
    dragging = { dx: e.clientX - el.offsetLeft, dy: e.clientY - el.offsetTop };
    bar.setPointerCapture(e.pointerId);
  });
  bar.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const nx = Math.min(Math.max(0, e.clientX - dragging.dx), window.innerWidth - 80);
    const ny = Math.min(Math.max(0, e.clientY - dragging.dy), window.innerHeight - 40);
    el.style.left = nx + 'px'; el.style.top = ny + 'px';
  });
  bar.addEventListener('pointerup', () => (dragging = null));
  el.addEventListener('pointerdown', () => { el.style.zIndex = ++floatWin.z; });
  const api = {
    el, body: bodyEl, bar,
    get visible() { return el.style.display !== 'none'; },
    show() { el.style.display = 'flex'; el.style.zIndex = ++floatWin.z; api.onShow && api.onShow(); },
    hide() { el.style.display = 'none'; onClose && onClose(); },
    toggle() { api.visible ? api.hide() : api.show(); },
    destroy() { el.remove(); },
  };
  closeBtn.onclick = () => api.hide();
  return api;
}
floatWin.z = 500;

export function download(name, text, mime = 'application/json') {
  const bridge = window.webkit?.messageHandlers?.store;
  if (bridge) return bridge.postMessage({ op: 'saveAs', key: name, value: text });
  const a = h('a', { href: URL.createObjectURL(new Blob([text], { type: mime })), download: name });
  document.body.append(a); a.click(); a.remove();
}

export function readFile(file, as = 'arraybuffer') {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = () => rej(r.error);
    as === 'text' ? r.readAsText(file) : r.readAsArrayBuffer(file);
  });
}
