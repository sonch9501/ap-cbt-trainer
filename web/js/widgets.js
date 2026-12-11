// 電卓・メモ・アプリ内クリップボード
import { h, floatWin } from './util.js';

// ---- アプリ内クリップボード（本番同様、ボタンでのみ操作） ----
export const clip = { text: '' };

export function clipCut(target) { return clipOp(target, 'cut'); }
export function clipCopy(target) { return clipOp(target, 'copy'); }
export function clipPaste(target) { return clipOp(target, 'paste'); }

function clipOp(target, op) {
  if (!target) return;
  if (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT') {
    const s = target.selectionStart ?? 0, e = target.selectionEnd ?? 0;
    const v = target.value;
    if (op !== 'paste') {
      if (s === e) return;
      clip.text = v.slice(s, e);
      if (op === 'cut') { target.value = v.slice(0, s) + v.slice(e); target.setSelectionRange(s, s); target.dispatchEvent(new Event('input', { bubbles: true })); }
    } else {
      let ins = clip.text;
      const max = +target.dataset.maxlen || 0;
      if (max) ins = ins.slice(0, Math.max(0, max - (v.length - (e - s))));
      target.value = v.slice(0, s) + ins + v.slice(e);
      target.setSelectionRange(s + ins.length, s + ins.length);
      target.dispatchEvent(new Event('input', { bubbles: true }));
    }
    target.focus();
    return;
  }
  // contenteditable
  const sel = window.getSelection();
  if (!sel.rangeCount || !target.contains(sel.anchorNode)) { target.focus(); if (op !== 'paste') return; }
  if (op !== 'paste') {
    const t = sel.toString();
    if (!t) return;
    clip.text = t;
    if (op === 'cut') document.execCommand('delete');
  } else {
    target.focus();
    document.execCommand('insertText', false, clip.text);
  }
}

// ---- 電卓 ----
export function createCalculator() {
  const win = floatWin({ title: '電卓', cls: 'calc', x: window.innerWidth - 300, y: 120, w: 240, hgt: 0, resizable: false });
  const disp = h('div', { class: 'calc-disp' }, '0');
  const st = { cur: '0', acc: null, op: null, fresh: true };
  const fmt = (n) => {
    if (!isFinite(n)) return 'Error';
    const s = String(+n.toPrecision(12));
    return s.length > 14 ? n.toExponential(8) : s;
  };
  const calc = (a, b, op) => ({ '+': a + b, '−': a - b, '×': a * b, '÷': b === 0 ? NaN : a / b }[op]);
  const show = () => (disp.textContent = st.cur);
  const press = (k) => {
    if (/^[0-9]$/.test(k)) {
      st.cur = st.fresh || st.cur === '0' ? k : (st.cur.length < 14 ? st.cur + k : st.cur);
      st.fresh = false;
    } else if (k === '.') {
      if (st.fresh) { st.cur = '0.'; st.fresh = false; } else if (!st.cur.includes('.')) st.cur += '.';
    } else if ('+−×÷'.includes(k)) {
      if (st.op && !st.fresh) st.cur = fmt(calc(st.acc, parseFloat(st.cur), st.op));
      st.acc = parseFloat(st.cur); st.op = k; st.fresh = true;
    } else if (k === '=') {
      if (st.op) { st.cur = fmt(calc(st.acc, parseFloat(st.cur), st.op)); st.op = null; st.acc = null; st.fresh = true; }
    } else if (k === 'C') { Object.assign(st, { cur: '0', acc: null, op: null, fresh: true }); }
    else if (k === 'CE') { st.cur = '0'; st.fresh = true; }
    else if (k === '←') { if (!st.fresh) st.cur = st.cur.length > 1 ? st.cur.slice(0, -1) : '0'; }
    else if (k === '±') { st.cur = st.cur.startsWith('-') ? st.cur.slice(1) : (st.cur === '0' ? '0' : '-' + st.cur); }
    else if (k === '%') { st.cur = fmt(parseFloat(st.cur) / 100); st.fresh = true; }
    else if (k === '√') { st.cur = fmt(Math.sqrt(parseFloat(st.cur))); st.fresh = true; }
    show();
  };
  const keys = ['C', 'CE', '←', '÷', '7', '8', '9', '×', '4', '5', '6', '−', '1', '2', '3', '+', '±', '0', '.', '=', '√', '%'];
  const pad = h('div', { class: 'calc-pad' }, keys.map((k) => h('button', { class: 'calc-k' + ('+−×÷='.includes(k) ? ' op' : ''), onclick: () => press(k) }, k)));
  win.body.append(disp, pad);
  const sizes = { 小: 200, 中: 240, 大: 320 };
  const tools = Object.keys(sizes).map((s) => h('button', { class: 'mini', onclick: () => { win.el.style.width = sizes[s] + 'px'; win.el.dataset.size = s; } }, s));
  win.bar.querySelector('.fwin-tools').append(...tools);
  win.el.dataset.size = '中';
  win.el.addEventListener('keydown', (e) => {
    const map = { '+': '+', '-': '−', '*': '×', '/': '÷', Enter: '=', '=': '=', Escape: 'C', Backspace: '←', '.': '.' };
    if (/^[0-9]$/.test(e.key)) press(e.key);
    else if (map[e.key]) press(map[e.key]);
    else return;
    e.preventDefault();
  });
  win.el.tabIndex = 0;
  return win;
}

// ---- メモ ----
export function createMemo({ onChange, getIme, setIme } = {}) {
  const ed = h('div', { class: 'memo-ed', contenteditable: 'true', spellcheck: false });
  const q = h('input', { class: 'memo-q', placeholder: '検索' });
  const cnt = h('span', { class: 'memo-cnt' }, '');
  let hits = [], hi = -1;
  const supportsHL = typeof CSS !== 'undefined' && CSS.highlights && typeof Highlight !== 'undefined';

  const search = () => {
    hits = []; hi = -1;
    const term = q.value;
    if (supportsHL) { CSS.highlights.delete('memo-hit'); CSS.highlights.delete('memo-cur'); }
    if (!term) { cnt.textContent = ''; return; }
    const walker = document.createTreeWalker(ed, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = walker.nextNode())) {
      let i = 0;
      while ((i = n.data.indexOf(term, i)) >= 0) {
        const r = new Range(); r.setStart(n, i); r.setEnd(n, i + term.length); hits.push(r); i += term.length;
      }
    }
    if (supportsHL && hits.length) CSS.highlights.set('memo-hit', new Highlight(...hits));
    if (hits.length) go(0); else cnt.textContent = '0件';
  };
  const go = (d) => {
    if (!hits.length) return;
    hi = d === 0 ? 0 : (hi + d + hits.length) % hits.length;
    cnt.textContent = `${hi + 1}/${hits.length}`;
    const r = hits[hi];
    if (supportsHL) CSS.highlights.set('memo-cur', new Highlight(r));
    else { const s = getSelection(); s.removeAllRanges(); s.addRange(r); }
    const rect = r.getBoundingClientRect(), er = ed.getBoundingClientRect();
    if (rect.top < er.top || rect.bottom > er.bottom) ed.scrollTop += rect.top - er.top - 30;
  };
  q.addEventListener('input', search);
  q.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(e.shiftKey ? -1 : 1); } });

  const mark = (color) => {
    const sel = getSelection();
    if (!sel.rangeCount || sel.isCollapsed || !ed.contains(sel.anchorNode)) return;
    document.execCommand('styleWithCSS', false, true);
    document.execCommand('hiliteColor', false, color);
    sel.collapseToEnd();
    onChange && onChange();
  };
  const imeBtn = h('button', { class: 'mini', onclick: () => { setIme && setIme(getIme() === 'romaji' ? 'kana' : 'romaji'); imeBtn.textContent = imeLabel(); } });
  const imeLabel = () => (getIme && getIme() === 'kana' ? 'かな' : 'ローマ字');
  imeBtn.textContent = imeLabel();
  const semi = h('label', { class: 'chk' }, h('input', { type: 'checkbox', onchange: (e) => win.el.classList.toggle('semi', e.target.checked) }), '半透明');

  const toolbar = h('div', { class: 'memo-tb' },
    semi,
    h('span', { class: 'sep' }),
    q, h('button', { class: 'mini', title: '前へ', onclick: () => go(-1) }, '∧'), h('button', { class: 'mini', title: '次へ', onclick: () => go(1) }, '∨'), cnt,
    h('span', { class: 'sep' }),
    h('button', { class: 'mk mk-red', title: 'マーカー赤', onmousedown: (e) => { e.preventDefault(); mark('#ffb3b3'); } }),
    h('button', { class: 'mk mk-blue', title: 'マーカー青', onmousedown: (e) => { e.preventDefault(); mark('#b3d1ff'); } }),
    h('button', { class: 'mk mk-yellow', title: 'マーカー黄', onmousedown: (e) => { e.preventDefault(); mark('#fff2a8'); } }),
    h('button', { class: 'mk mk-white', title: 'マーカー消去（白）', onmousedown: (e) => { e.preventDefault(); mark('transparent'); } }),
    h('span', { class: 'sep' }),
    h('button', { class: 'mini', onmousedown: (e) => { e.preventDefault(); clipCut(ed); onChange && onChange(); } }, 'カット'),
    h('button', { class: 'mini', onmousedown: (e) => { e.preventDefault(); clipCopy(ed); } }, 'コピー'),
    h('button', { class: 'mini', onmousedown: (e) => { e.preventDefault(); clipPaste(ed); onChange && onChange(); } }, 'ペースト'),
    h('span', { class: 'sep' }), imeBtn);

  const win = floatWin({ title: 'メモ', cls: 'memo', x: 160, y: 110, w: 560, hgt: 360 });
  win.body.append(toolbar, ed);
  ed.addEventListener('input', () => { onChange && onChange(); if (q.value) search(); });
  win.onShow = () => { imeBtn.textContent = imeLabel(); };
  win.editor = ed;
  win.getHTML = () => ed.innerHTML;
  win.setHTML = (s) => { ed.innerHTML = s || ''; };
  return win;
}
