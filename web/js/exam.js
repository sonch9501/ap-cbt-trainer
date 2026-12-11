// 試験画面（IPA 科目B群 CBT画面の操作仕様を再現）
import { h, $, $$, fmtTime, floatWin, alertBox, confirmBox, dialog, normalize } from './util.js';
import { openPdf, renderPage, pageAspect } from './pdf.js';
import { loadPdf, saveSession, clearSession } from './store.js';
import { createCalculator, createMemo, clipCut, clipCopy, clipPaste } from './widgets.js';

const INK = { red: 'rgba(255,40,40,0.38)', blue: 'rgba(30,110,255,0.35)', yellow: 'rgba(255,225,0,0.55)' };
const INK_SIZES = [{ label: '細', px: 6 }, { label: '中', px: 12 }, { label: '太', px: 20 }];

export function isAnswered(v) {
  return Array.isArray(v) ? v.length > 0 : v != null && String(v).trim() !== '';
}

export async function runExam({ root, set, settings, state, onFinish, onSettings }) {
  const st = state;
  const rule = st.rule;
  const need = rule.choose == null ? null : rule.required.length + rule.choose;
  const qByNo = new Map(set.questions.map((q) => [q.no, q]));
  let doc = null;
  if (set.problemPdf) {
    const bytes = await loadPdf(set.problemPdf);
    if (!bytes) { await alertBox('問題PDFが見つかりません。問題セットを再登録してください。'); return onFinish(null); }
    doc = await openPdf(set.problemPdf, bytes);
  }
  const ui = { tool: 'off', inkSize: 1, zoom: st.zoom || 100, views: [], focusKey: null };
  const timers = [];
  const wins = [];

  // ---------- DOM ----------
  const timerEl = h('b', { class: 'timer-v' }, '--:--');
  const top = h('header', { class: 'ex-top' },
    h('div', { class: 'ex-name' }, set.title, h('span', { class: 'ex-mode' }, st.mode === 'practice' ? '演習モード' : '本番モード')),
    h('div', { class: 'timer' }, '残り時間', timerEl),
    h('div', { class: 'grow' }),
    h('button', { class: 'tbtn', onclick: () => memo.toggle() }, 'メモ'),
    h('button', { class: 'tbtn', onclick: () => notice.toggle() }, '注意事項'),
    h('button', { class: 'tbtn', onclick: () => document.documentElement.classList.toggle('invert') }, '白黒反転'),
    h('button', { class: 'tbtn', onclick: () => openSelect(false) }, '問題選択'),
    h('button', { class: 'tbtn end', onclick: () => endExam() }, '試験終了'));

  const zoomIn = h('input', { type: 'range', min: 50, max: 250, step: 10, value: ui.zoom, class: 'zoom' });
  const zoomLbl = h('span', { class: 'zoom-lbl' }, ui.zoom + '%');
  const toolBtns = {};
  const mkTool = (k, label, cls) => (toolBtns[k] = h('button', { class: 'tool ' + cls, title: label, onclick: () => setTool(k) }, label));
  const sizeBtn = h('button', { class: 'tool', onclick: () => { ui.inkSize = (ui.inkSize + 1) % INK_SIZES.length; sizeBtn.textContent = 'サイズ：' + INK_SIZES[ui.inkSize].label; } }, 'サイズ：中');
  const qLabel = h('span', { class: 'q-label' });
  const qToolbar = h('div', { class: 'q-tb' },
    qLabel,
    h('span', { class: 'tb-grp' }, '縮小', zoomIn, '拡大', zoomLbl),
    h('span', { class: 'tb-grp' }, 'マーカー',
      mkTool('off', 'オフ', 't-off'), mkTool('red', '', 't-red'), mkTool('blue', '', 't-blue'), mkTool('yellow', '', 't-yellow'), mkTool('eraser', '消しゴム', 't-eraser'),
      sizeBtn,
      h('button', { class: 'tool', onclick: clearInk }, 'クリア')));
  const qScroll = h('div', { class: 'q-scroll' });
  const qPane = h('section', { class: 'ex-q', style: { flexBasis: (st.split || 58) + '%' } }, qToolbar, qScroll);
  const splitter = h('div', { class: 'splitter', title: 'ドラッグで表示割合を変更' });
  const aHead = h('div', { class: 'a-head' });
  const aScroll = h('div', { class: 'a-scroll' });
  const aPane = h('section', { class: 'ex-a' }, aHead, aScroll);
  const statusPanel = h('div', { class: 'status-panel' });
  const prevBtn = h('button', { class: 'bbtn', onclick: () => step(-1) }, '◀ 前の問題');
  const nextBtn = h('button', { class: 'bbtn', onclick: () => step(1) }, '次の問題 ▶');
  const bottom = h('footer', { class: 'ex-bottom' },
    h('button', { class: 'bbtn', onclick: () => { statusPanel.classList.toggle('open'); renderStatus(); } }, '解答状況'),
    h('button', { class: 'bbtn', onclick: () => calc.toggle() }, '電卓'),
    h('button', { class: 'bbtn', onclick: () => { sep.toggle(); } }, '問題（別画面）'),
    h('div', { class: 'grow' }),
    h('button', { class: 'bbtn review', onclick: toggleReviewAll }, '後で見直す'),
    prevBtn, nextBtn);
  const main = h('div', { class: 'ex-main' }, qPane, splitter, aPane);
  const wrap = h('div', { class: 'exam' }, top, main, statusPanel, bottom);
  root.replaceChildren(wrap);

  // ---------- 付属ウィンドウ ----------
  const calc = createCalculator(); wins.push(calc);
  const memo = createMemo({
    onChange: () => { st.memo = memo.getHTML(); persist(); },
    getIme: () => st.ime, setIme: (v) => { st.ime = v; persist(); },
  });
  memo.setHTML(st.memo); wins.push(memo);
  const notice = createNotice(); wins.push(notice);
  const sep = createSeparate(); wins.push(sep);

  // ---------- キー制限（本番再現） ----------
  const keyGuard = (e) => {
    if (!settings.strictKeys) return;
    const k = (e.key || '').toLowerCase();
    if ((e.metaKey || e.ctrlKey) && ['c', 'v', 'x', 'f', 'p', 's'].includes(k)) { e.preventDefault(); e.stopPropagation(); }
  };
  const ctxGuard = (e) => { if (settings.strictKeys) e.preventDefault(); };
  document.addEventListener('keydown', keyGuard, true);
  document.addEventListener('contextmenu', ctxGuard, true);
  document.addEventListener('copy', ctxGuard, true);
  document.addEventListener('paste', ctxGuard, true);
  document.addEventListener('cut', ctxGuard, true);

  // ---------- 保存 ----------
  let persistT = null;
  function persist() {
    clearTimeout(persistT);
    persistT = setTimeout(() => {
      st.remainingSec = Math.max(0, (st.endsAt - Date.now()) / 1000);
      st.zoom = ui.zoom;
      saveSession(st);
    }, 600);
  }

  // ---------- タイマー ----------
  function tick() {
    const rem = (st.endsAt - Date.now()) / 1000;
    timerEl.textContent = fmtTime(rem);
    timerEl.parentElement.classList.toggle('warn', rem <= 300);
    if (rem <= 0) finish(true);
  }
  tick();
  timers.push(setInterval(tick, 500));
  timers.push(setInterval(persist, 15000));

  // ---------- 問題選択 ----------
  const allNos = set.questions.map((q) => q.no).sort((a, b) => a - b);
  async function openSelect(first) {
    const sel = new Set(st.selected.length ? st.selected : rule.required);
    const counter = h('div', { class: 'sel-count' });
    const grid = h('div', { class: 'sel-grid' });
    const upd = () => {
      counter.textContent = need ? `選択中：${sel.size}／${need}問` : `選択中：${sel.size}問`;
      $$('.sel-q', grid).forEach((b) => b.classList.toggle('on', sel.has(+b.dataset.no)));
    };
    for (const no of allNos) {
      const q = qByNo.get(no);
      const req = rule.required.includes(no);
      const selectable = req || rule.choose == null || rule.from.includes(no);
      grid.append(h('button', {
        class: 'sel-q' + (req ? ' req' : ''), 'data-no': no, disabled: !selectable,
        onclick: async () => {
          if (req) return;
          if (sel.has(no)) sel.delete(no);
          else {
            if (need && sel.size >= need) { await alertBox(`選択できる問題数は${need}問です。\n他の問題の選択を解除してから選択してください。`, '問題選択'); return; }
            sel.add(no);
          }
          upd();
        },
      }, h('span', { class: 'sel-no' }, `問${no}`), h('span', { class: 'sel-t' }, q.title || ''), req ? h('span', { class: 'sel-req' }, '必須') : null));
    }
    upd();
    const guide = need
      ? `問${rule.required.join('・問')}は必須問題です。問${rule.from[0]}～問${rule.from[rule.from.length - 1]}から${rule.choose}問を選択してください。\n選択後、必ず［選択］ボタンを押してください。押さないと選択内容が反映されません。`
      : '演習する問題を選択してください（複数可）。選択後、［選択］ボタンを押してください。';
    const body = h('div', {}, h('p', { class: 'sel-guide' }, guide), counter, grid);
    const buttons = [{ label: '選択', value: true, cls: 'primary' }];
    if (!first) buttons.push({ label: 'キャンセル', value: false });
    while (true) {
      const ok = await dialog({ title: '問題選択', body, buttons, cls: 'wide' });
      if (!ok) return false;
      if (sel.size === 0) { await alertBox('問題を1問以上選択してください。', '問題選択'); continue; }
      break;
    }
    st.selected = [...sel].sort((a, b) => a - b);
    if (!st.selected.includes(st.cur)) st.cur = st.selected[0];
    persist();
    show(st.cur);
    return true;
  }

  // ---------- 表示 ----------
  function show(no) {
    st.cur = no;
    const q = qByNo.get(no);
    qLabel.textContent = `問${no}`;
    renderQuestion(q);
    renderAnswers(q);
    const idx = st.selected.indexOf(no);
    prevBtn.disabled = idx <= 0;
    nextBtn.disabled = idx < 0 || idx >= st.selected.length - 1;
    renderStatus();
    if (sep.visible) sep.render();
    persist();
  }
  function step(d) {
    const idx = st.selected.indexOf(st.cur);
    const n = st.selected[idx + d];
    if (n != null) show(n);
  }

  // ---------- 問題文（左） ----------
  let io = null;
  function contentWidth() { return Math.max(300, (qScroll.clientWidth - 28) * ui.zoom / 100); }
  function renderQuestion(q, keepScroll = false) {
    const ratio = keepScroll && qScroll.scrollHeight ? qScroll.scrollTop / qScroll.scrollHeight : 0;
    io && io.disconnect();
    ui.views = [];
    qScroll.replaceChildren();
    const W = contentWidth();
    if (q.html) {
      const inner = h('div', { class: 'htmlq', html: q.html, style: { fontSize: (W / 720) * 15 + 'px' } });
      const pg = h('div', { class: 'pg htmlpg', style: { width: W + 'px' } }, inner);
      qScroll.append(pg);
      ui.views.push(attachInk(pg, `${q.no}:html`));
    } else if (doc) {
      const [a, b] = q.pages;
      io = new IntersectionObserver((ents) => {
        for (const e of ents) if (e.isIntersecting && !e.target._rendered) drawPdfPage(e.target);
      }, { root: qScroll, rootMargin: '600px 0px' });
      for (let p = a; p <= b; p++) {
        const cv = h('canvas', { class: 'pdfc' });
        const pg = h('div', { class: 'pg', style: { width: W + 'px', height: W * 1.414 + 'px' }, 'data-p': p }, cv);
        pg._cv = cv; pg._p = p;
        qScroll.append(pg);
        pageAspect(doc, p).then((asp) => { pg.style.height = W * asp + 'px'; sizeInkFor(pg); });
        ui.views.push(attachInk(pg, `${q.no}:${p}`));
        io.observe(pg);
      }
    }
    requestAnimationFrame(() => { ui.views.forEach(sizeInk); if (keepScroll) qScroll.scrollTop = ratio * qScroll.scrollHeight; });
    setTool(ui.tool);
  }
  async function drawPdfPage(pg) {
    pg._rendered = true;
    const W = parseFloat(pg.style.width);
    try {
      const ok = await renderPage(doc, pg._p, pg._cv, W);
      if (ok) { pg.style.height = 'auto'; sizeInkFor(pg); }
    } catch (e) { pg._rendered = false; console.error(e); }
  }
  function sizeInkFor(pg) { const v = ui.views.find((x) => x.wrapper === pg); v && sizeInk(v); }

  // ---------- マーカー ----------
  function attachInk(wrapper, key) {
    const cv = h('canvas', { class: 'ink' });
    wrapper.append(cv);
    const v = { wrapper, cv, key, cur: null };
    cv.addEventListener('pointerdown', (e) => {
      if (ui.tool === 'off') return;
      cv.setPointerCapture(e.pointerId);
      const W = wrapper.clientWidth, r = cv.getBoundingClientRect();
      const pt = [(e.clientX - r.left) / W, (e.clientY - r.top) / W];
      if (ui.tool === 'eraser') { erase(v, pt); return; }
      v.cur = { c: ui.tool, w: INK_SIZES[ui.inkSize].px / W, p: [pt] };
    });
    cv.addEventListener('pointermove', (e) => {
      if (ui.tool === 'off' || !(e.buttons & 1)) return;
      const W = wrapper.clientWidth, r = cv.getBoundingClientRect();
      const pt = [(e.clientX - r.left) / W, (e.clientY - r.top) / W];
      if (ui.tool === 'eraser') { erase(v, pt); return; }
      if (v.cur) { v.cur.p.push(pt); drawInk(v); }
    });
    const up = () => {
      if (v.cur) {
        (st.markers[key] ||= []).push(v.cur);
        v.cur = null; drawInk(v); persist();
      }
    };
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);
    return v;
  }
  function sizeInk(v) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = v.wrapper.clientWidth, hh = v.wrapper.clientHeight;
    v.cv.width = Math.max(1, w * dpr); v.cv.height = Math.max(1, hh * dpr);
    v.cv.style.width = w + 'px'; v.cv.style.height = hh + 'px';
    drawInk(v);
  }
  function drawInk(v) {
    const ctx = v.cv.getContext('2d');
    const dpr = v.cv.width / Math.max(1, v.wrapper.clientWidth);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, v.cv.width, v.cv.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const W = v.wrapper.clientWidth;
    const strokes = (st.markers[v.key] || []).concat(v.cur ? [v.cur] : []);
    for (const s of strokes) {
      ctx.strokeStyle = INK[s.c]; ctx.lineWidth = s.w * W; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.globalCompositeOperation = 'multiply';
      ctx.beginPath();
      s.p.forEach(([x, y], i) => (i ? ctx.lineTo(x * W, y * W) : ctx.moveTo(x * W, y * W)));
      if (s.p.length === 1) ctx.lineTo(s.p[0][0] * W + 0.1, s.p[0][1] * W);
      ctx.stroke();
    }
  }
  function erase(v, [x, y]) {
    const arr = st.markers[v.key];
    if (!arr || !arr.length) return;
    const W = v.wrapper.clientWidth;
    const r = 12 / W;
    const keep = arr.filter((s) => !s.p.some(([px, py]) => Math.hypot(px - x, py - y) < r + s.w / 2));
    if (keep.length !== arr.length) { st.markers[v.key] = keep; drawInk(v); persist(); }
  }
  async function clearInk() {
    const keys = ui.views.map((v) => v.key).filter((k) => st.markers[k]?.length);
    if (!keys.length) return;
    if (!(await confirmBox('表示中の問題に引いたマーカーをすべて消去しますか？', 'クリア'))) return;
    keys.forEach((k) => delete st.markers[k]);
    ui.views.forEach(drawInk); persist();
  }
  function setTool(t) {
    ui.tool = t;
    Object.entries(toolBtns).forEach(([k, b]) => b.classList.toggle('on', k === t));
    qScroll.classList.toggle('drawing', t !== 'off');
    qScroll.classList.toggle('erasing', t === 'eraser');
  }

  // ズーム・リサイズ
  let rzT = null;
  const rerender = () => { clearTimeout(rzT); rzT = setTimeout(() => st.cur && renderQuestion(qByNo.get(st.cur), true), 180); };
  zoomIn.addEventListener('input', () => { ui.zoom = +zoomIn.value; zoomLbl.textContent = ui.zoom + '%'; rerender(); });
  let lastW = 0;
  const ro = new ResizeObserver(() => { if (Math.abs(qScroll.clientWidth - lastW) > 4) { lastW = qScroll.clientWidth; rerender(); } });
  ro.observe(qScroll);
  splitter.addEventListener('pointerdown', (e) => {
    splitter.setPointerCapture(e.pointerId);
    const move = (ev) => {
      const r = main.getBoundingClientRect();
      const pct = Math.min(80, Math.max(25, ((ev.clientX - r.left) / r.width) * 100));
      qPane.style.flexBasis = pct + '%'; st.split = pct;
    };
    const upH = () => { splitter.removeEventListener('pointermove', move); splitter.removeEventListener('pointerup', upH); persist(); };
    splitter.addEventListener('pointermove', move);
    splitter.addEventListener('pointerup', upH);
  });

  // ---------- 解答欄（右） ----------
  function renderAnswers(q) {
    aHead.replaceChildren(h('b', {}, `問${q.no}`), ' ', q.title || '', h('span', { class: 'a-pts' }, '解答欄'));
    aScroll.replaceChildren();
    q.setsumon.forEach((g, gi) => {
      const key = `${q.no}-${gi}`;
      const chk = h('input', { type: 'checkbox', checked: !!st.review[key], onchange: (e) => { st.review[key] = e.target.checked; block.classList.toggle('rv', e.target.checked); renderStatus(); persist(); } });
      const block = h('div', { class: 'sg' + (st.review[key] ? ' rv' : ''), 'data-key': key },
        h('label', { class: 'rv-chk' }, chk, '後で見直す'),
        h('div', { class: 'sg-title' }, g.label),
        g.items.map((it) => renderItem(it)));
      block.addEventListener('focusin', () => { ui.focusKey = key; renderStatus(); });
      block.addEventListener('pointerdown', () => { ui.focusKey = key; renderStatus(); });
      aScroll.append(block);
    });
    aScroll.scrollTop = 0;
  }

  function setAns(id, v) { st.answers[id] = v; renderStatus(); persist(); }

  function renderItem(it) {
    const v = st.answers[it.id];
    const lbl = it.label ? h('div', { class: 'it-label' }, it.label) : null;
    let w;
    if (it.type === 'choice') {
      w = h('div', { class: 'opts' }, (it.options || []).map((o) => h('button', {
        class: 'opt' + (v === o ? ' on' : ''),
        onclick: (e) => {
          const nv = st.answers[it.id] === o ? '' : o;
          $$('.opt', e.target.parentElement).forEach((b) => b.classList.toggle('on', b.textContent === nv));
          setAns(it.id, nv);
        },
      }, o)));
    } else if (it.type === 'multi') {
      const cur = new Set(Array.isArray(v) ? v : []);
      w = h('div', { class: 'opts multi' }, (it.options || []).map((o) => h('label', { class: 'mchk' },
        h('input', { type: 'checkbox', checked: cur.has(o), onchange: (e) => { e.target.checked ? cur.add(o) : cur.delete(o); setAns(it.id, (it.options || []).filter((x) => cur.has(x))); } }), o)));
    } else if (it.type === 'select') {
      w = h('select', { class: 'sel', onchange: (e) => setAns(it.id, e.target.value) },
        h('option', { value: '' }, '　'),
        (it.options || []).map((o) => h('option', { value: o, selected: v === o }, o)));
    } else if (it.type === 'line') {
      const inp = h('input', { type: 'text', class: 'line', value: v || '', 'data-maxlen': it.maxLen || '', style: it.maxLen ? { width: Math.min(100, it.maxLen * 1.25 + 3) + 'em' } : null });
      bindLimit(inp, it, (val) => setAns(it.id, val));
      w = h('div', { class: 'line-w' }, inp, it.maxLen ? h('span', { class: 'lim' }, `${it.maxLen}字以内${it.charset === 'num' ? '（数字）' : ''}`) : null);
    } else {
      const ta = h('textarea', { class: 'mline', rows: Math.min(8, Math.max(2, Math.ceil((it.maxLen || 60) / 25))), 'data-maxlen': it.maxLen || '' });
      ta.value = v || '';
      const counter = h('span', { class: 'cnt' });
      const updC = () => (counter.textContent = it.maxLen ? `${[...ta.value].length}／${it.maxLen}` : `${[...ta.value].length}文字`);
      bindLimit(ta, it, (val) => { setAns(it.id, val); updC(); });
      updC();
      w = h('div', { class: 'mline-w' },
        h('div', { class: 'mline-tb' },
          h('button', { class: 'mini', onmousedown: (e) => { e.preventDefault(); clipCut(ta); } }, 'カット'),
          h('button', { class: 'mini', onmousedown: (e) => { e.preventDefault(); clipCopy(ta); } }, 'コピー'),
          h('button', { class: 'mini', onmousedown: (e) => { e.preventDefault(); clipPaste(ta); } }, 'ペースト')),
        ta, counter);
    }
    return h('div', { class: 'item', 'data-id': it.id }, lbl, w);
  }

  function bindLimit(el, it, cb) {
    let composing = false;
    const enforce = () => {
      if (composing) return;
      let val = el.value;
      if (it.charset === 'num') {
        const nv = normalize(val).replace(/[^0-9.\-]/g, '');
        if (nv !== val) val = nv;
      }
      if (it.maxLen) {
        const chars = [...val];
        if (chars.length > it.maxLen) val = chars.slice(0, it.maxLen).join('');
      }
      if (val !== el.value) { const p = el.selectionStart; el.value = val; try { el.setSelectionRange(Math.min(p, val.length), Math.min(p, val.length)); } catch {} }
      cb(el.value);
    };
    el.addEventListener('compositionstart', () => (composing = true));
    el.addEventListener('compositionend', () => { composing = false; enforce(); });
    el.addEventListener('input', enforce);
  }

  // ---------- 解答状況 ----------
  function groupStatus(no, gi) {
    const key = `${no}-${gi}`;
    const g = qByNo.get(no).setsumon[gi];
    const done = g.items.filter((it) => isAnswered(st.answers[it.id])).length;
    let s = 'none';
    if (ui.focusKey === key && st.cur === no) s = 'doing';
    else if (st.review[key]) s = 'review';
    else if (done === g.items.length) s = 'done';
    return { s, done, total: g.items.length };
  }
  function renderStatus() {
    if (!statusPanel.classList.contains('open')) return;
    const legend = h('div', { class: 'legend' },
      ['none:未解答', 'done:解答済み', 'review:後で見直すもの', 'doing:解答中'].map((x) => { const [c, t] = x.split(':'); return h('span', { class: 'chip ' + c }, t); }),
      h('button', { class: 'mini', onclick: () => statusPanel.classList.remove('open') }, '閉じる'));
    const rows = st.selected.map((no) => h('div', { class: 'st-row' + (no === st.cur ? ' cur' : '') },
      h('span', { class: 'st-q' }, `問${no}`),
      qByNo.get(no).setsumon.map((g, gi) => {
        const r = groupStatus(no, gi);
        return h('button', { class: 'chip ' + r.s, onclick: () => goto(no, gi) }, `${g.label}`, h('small', {}, ` ${r.done}/${r.total}`));
      })));
    statusPanel.replaceChildren(legend, h('div', { class: 'st-rows' }, rows));
  }
  function goto(no, gi) {
    if (st.cur !== no) show(no);
    const el = aScroll.querySelector(`[data-key="${no}-${gi}"]`);
    if (el) { el.scrollIntoView({ block: 'start', behavior: 'smooth' }); ui.focusKey = `${no}-${gi}`; renderStatus(); el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 900); }
  }
  function toggleReviewAll() {
    const q = qByNo.get(st.cur);
    const keys = q.setsumon.map((_, gi) => `${q.no}-${gi}`);
    const allOn = keys.every((k) => st.review[k]);
    keys.forEach((k) => (st.review[k] = !allOn));
    renderAnswers(q); renderStatus(); persist();
  }

  // ---------- 別画面・注意事項 ----------
  function createSeparate() {
    let z = 100;
    const scroll = h('div', { class: 'sep-scroll' });
    const zr = h('input', { type: 'range', min: 50, max: 250, step: 10, value: 100, class: 'zoom', oninput: (e) => { z = +e.target.value; w.render(); } });
    const w = floatWin({
      title: '問題（別画面）', cls: 'sepwin', x: 60, y: 70, w: Math.min(760, window.innerWidth - 120), hgt: Math.min(620, window.innerHeight - 140),
      tools: [h('span', { class: 'mini-l' }, '縮小'), zr, h('span', { class: 'mini-l' }, '拡大'),
        h('button', { class: 'mini', onclick: () => { Object.assign(w.el.style, { left: '20px', top: '20px', width: window.innerWidth - 40 + 'px', height: window.innerHeight - 40 + 'px' }); w.render(); } }, '大'),
        h('button', { class: 'mini', onclick: () => { Object.assign(w.el.style, { left: '60px', top: '70px', width: Math.min(760, window.innerWidth - 120) + 'px', height: Math.min(620, window.innerHeight - 140) + 'px' }); w.render(); } }, '標準'),
        h('button', { class: 'mini', onclick: () => w.hide() }, '閉じる')],
    });
    w.body.append(scroll);
    w.render = async () => {
      const q = qByNo.get(st.cur);
      if (!q) return;
      w.el.querySelector('.fwin-title').textContent = `問題（別画面）　問${q.no}`;
      scroll.replaceChildren();
      const W = Math.max(260, (scroll.clientWidth - 24) * z / 100);
      if (q.html) scroll.append(h('div', { class: 'pg htmlpg', style: { width: W + 'px' } }, h('div', { class: 'htmlq', html: q.html, style: { fontSize: (W / 720) * 15 + 'px' } })));
      else if (doc) for (let p = q.pages[0]; p <= q.pages[1]; p++) {
        const cv = h('canvas', { class: 'pdfc' });
        scroll.append(h('div', { class: 'pg' }, cv));
        renderPage(doc, p, cv, W).catch(() => {});
      }
    };
    w.onShow = () => requestAnimationFrame(() => w.render());
    new ResizeObserver(() => { if (w.visible) { clearTimeout(w._t); w._t = setTimeout(() => w.render(), 200); } }).observe(w.el);
    return w;
  }

  function createNotice() {
    const tabs = {
      注意事項: `・試験時間は${Math.round(st.timeLimitSec / 60)}分です。残り時間は画面上部に表示されます。残り時間が0になると自動的に終了します。\n・試験開始時に［問題選択］で解答する問題を選び、必ず［選択］ボタンを押してください。\n・解答は自動的に保存されます。\n・［試験終了］を押して確認画面で［はい］を押すと、試験が終了し解答を変更できなくなります。`,
      問題選択: `${need ? `問${rule.required.join('・')}は必須、問${rule.from[0]}～問${rule.from[rule.from.length - 1]}から${rule.choose}問を選択します（選択中：○／${need}問）。` : '演習モードでは任意の問題を選択できます。'}\n必要数を超えて選択しようとするとメッセージが表示されます。\n試験中も画面上部の［問題選択］から選択を変更できます。選択していない問題の解答は採点されません。`,
      '問題（別画面）': '同じ問題文を別のウィンドウで表示します。文章と図表を同時に見たいときに使います。\n［大］［標準］またはウィンドウ枠のドラッグで大きさを変更できます。\n※別画面にはマーカーは同期されません。',
      マーカー: '問題文の上部ツールバーでマーカー（赤・青・黄）を選ぶと、問題文に直接線を引けます。\n消しゴムで線を消せます。［サイズ］で太さ、［クリア］で表示中の問題のマーカーを一括消去します。\n［オフ］にすると通常のスクロール操作に戻ります。マーカーは試験終了まで残ります。',
      解答欄: '選択ボタン：クリックで選択、もう一度クリックで解除。\n複数選択：該当するものをすべてチェック。\nプルダウン：一覧から選択。\n1行／複数行解答欄：キーボードで入力。字数上限を超えた文字は削除されます。複数行解答欄の右下に文字数を表示します。\nキーボードでのコピー・貼り付けはできません（設定で変更可）。カット・コピー・ペーストのボタンを使ってください。',
    };
    const body = h('div', { class: 'notice-body' });
    const tabBar = h('div', { class: 'tabs' }, Object.keys(tabs).map((k) => h('button', { class: 'tab', onclick: (e) => { $$('.tab', tabBar).forEach((b) => b.classList.toggle('on', b === e.target)); body.textContent = tabs[k]; } }, k)));
    const w = floatWin({ title: '注意事項', cls: 'notice', x: 200, y: 100, w: 560, hgt: 360, tools: [h('button', { class: 'mini', onclick: () => w.hide() }, '閉じる')] });
    w.body.append(tabBar, body);
    tabBar.firstChild.click();
    return w;
  }

  // ---------- 終了 ----------
  async function endExam() {
    let msg = '試験を終了しますか？\n終了すると解答を変更できません。';
    if (need && st.selected.length < need) msg = `選択した問題数が不足しています（選択中：${st.selected.length}／${need}問）。\n\n${msg}`;
    if (await confirmBox(msg, '試験終了')) finish(false);
  }
  let finished = false;
  function finish(auto) {
    if (finished) return;
    finished = true;
    timers.forEach(clearInterval);
    clearTimeout(persistT);
    ro.disconnect();
    io && io.disconnect();
    wins.forEach((w) => w.destroy());
    $$('.modal-ov').forEach((m) => m.remove());
    document.removeEventListener('keydown', keyGuard, true);
    document.removeEventListener('contextmenu', ctxGuard, true);
    ['copy', 'paste', 'cut'].forEach((ev) => document.removeEventListener(ev, ctxGuard, true));
    document.documentElement.classList.remove('invert');
    clearSession();
    const endedAt = Date.now();
    const usedSec = Math.min(st.timeLimitSec, Math.round(st.timeLimitSec - Math.max(0, (st.endsAt - endedAt) / 1000)));
    onFinish({
      id: st.id, setId: set.id, setTitle: set.title, mode: st.mode, rule,
      startedAt: st.startedAt, endedAt, usedSec, timeLimitSec: st.timeLimitSec, autoEnded: auto,
      selected: st.selected, answers: st.answers, review: st.review, grades: {}, finalized: false,
    });
  }

  // ---------- 開始 ----------
  if (!st.selected.length) {
    show(allNos[0]);
    await openSelect(true);
  } else show(st.cur || st.selected[0]);
}
