// 問題セット管理（PDF取り込み・編集・書き出し）
import { h, $$, uid, alertBox, confirmBox, toast, download, readFile, dialog } from './util.js';
import { openPdf, pageTexts, renderPage } from './pdf.js';
import { listSets, getSet, saveSet, deleteSet, savePdf, loadPdf, b64encode, b64decode } from './store.js';
import { detectQuestionStarts, buildRanges, parseSetsumon, KANA } from './parser.js';
import { AP_RULE } from './sample.js';

// claude.ai 上（埋め込みフレーム）ではダウンロード不可
const canDownload = !!window.webkit?.messageHandlers?.store || window.top === window;

const TYPES = { choice: '選択（単一）', multi: '複数選択', select: 'プルダウン', line: '1行記述', text: '複数行記述' };

export async function showManager({ root, onBack }) {
  const sets = await listSets();
  const rows = sets.map((s) => h('tr', {},
    h('td', {}, s.title, s.builtin ? h('span', { class: 'tag' }, '内蔵') : null),
    h('td', {}, `${s.questions.length}問`),
    h('td', {}, s.problemPdf ? '問題PDF' : 'HTML'),
    h('td', {}, `${s.timeLimitMin}分`),
    h('td', { class: 'acts' },
      h('button', { class: 'btn', onclick: () => showEditor({ root, setId: s.id, onBack: () => showManager({ root, onBack }) }) }, '編集'),
      canDownload ? h('button', { class: 'btn', onclick: () => exportSet(s) }, '書き出し') : null,
      s.builtin ? null : h('button', { class: 'btn danger', onclick: async () => {
        if (await confirmBox(`「${s.title}」を削除しますか？`, '削除')) { await deleteSet(s); showManager({ root, onBack }); }
      } }, '削除'))));
  const jsonIn = h('input', { type: 'file', accept: '.json,application/json', style: { display: 'none' }, onchange: async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try { await importSetJSON(await readFile(f, 'text')); toast('取り込みました'); showManager({ root, onBack }); }
    catch (err) { alertBox('取り込みに失敗しました：' + err.message); }
  } });
  root.replaceChildren(h('div', { class: 'page' },
    h('header', { class: 'pg-head' }, h('h2', {}, '問題セット管理'), h('div', { class: 'grow' }), h('button', { class: 'btn', onclick: onBack }, '戻る')),
    h('div', { class: 'card' },
      h('div', { class: 'row' },
        h('button', { class: 'btn primary', onclick: () => showImport({ root, onBack: () => showManager({ root, onBack }) }) }, 'PDFから問題セットを作成'),
        h('button', { class: 'btn', onclick: () => jsonIn.click() }, '書き出しファイル（.json）から取り込み'), jsonIn),
      h('p', { class: 'muted' }, 'IPAの公開問題（問題冊子PDF）を取り込むと、問ごとのページ範囲と設問・解答欄を自動で推定します。推定結果は編集画面で修正できます。')),
    h('table', { class: 'tbl' }, h('tr', {}, h('th', {}, '問題セット'), h('th', {}, '問題数'), h('th', {}, '形式'), h('th', {}, '時間'), h('th', {}, '')), rows)));
}

function showImport({ root, onBack }) {
  const title = h('input', { class: 'inp wide', placeholder: '例：令和6年度 秋期 応用情報 午後（科目B）' });
  const qf = h('input', { type: 'file', accept: 'application/pdf,.pdf', onchange: (e) => { const f = e.target.files[0]; if (f && !title.value) title.value = f.name.replace(/\.pdf$/i, ''); } });
  const fmt = h('select', { class: 'inp' },
    h('option', { value: 'ap' }, '応用情報 科目B（問1必須＋問2～11から4問選択・150分・60点）'),
    h('option', { value: 'free' }, 'カスタム（取り込み後に設定）'));
  const log = h('pre', { class: 'log' });
  const say = (s) => { log.textContent += s + '\n'; log.scrollTop = 1e9; };
  const go = h('button', { class: 'btn primary', onclick: async () => {
    const f = qf.files[0];
    if (!f) return alertBox('問題PDFを選択してください。');
    go.disabled = true;
    try {
      const set = await importFromPdf({ title: title.value || f.name, qFile: f, fmt: fmt.value, say });
      say('完了。編集画面を開きます…');
      showEditor({ root, setId: set.id, onBack, fresh: true });
    } catch (e) { console.error(e); say('エラー：' + e.message); go.disabled = false; }
  } }, '取り込み開始');
  root.replaceChildren(h('div', { class: 'page' },
    h('header', { class: 'pg-head' }, h('h2', {}, 'PDFから問題セットを作成'), h('div', { class: 'grow' }), h('button', { class: 'btn', onclick: onBack }, '戻る')),
    h('div', { class: 'card form' },
      h('label', {}, '問題セット名', title),
      h('label', {}, '問題冊子PDF（必須）', qf),
      h('label', {}, '試験形式', fmt),
      h('div', { class: 'row' }, go)),
    log));
}

async function importFromPdf({ title, qFile, fmt, say }) {
  const id = uid();
  const qBytes = new Uint8Array(await readFile(qFile));
  say(`問題PDFを読み込み中（${(qBytes.length / 1024 / 1024).toFixed(1)}MB）…`);
  const qDoc = await openPdf('tmp-q-' + id, qBytes);
  const texts = await pageTexts(qDoc, (i, n) => { if (i % 5 === 0 || i === n) say(`  テキスト抽出 ${i}/${n}`); });
  const starts = detectQuestionStarts(texts);
  say(`問の開始ページを検出：${starts.map((s) => `問${s.no}=p${s.page}`).join(' ') || '（検出できませんでした）'}`);
  let ranges = buildRanges(starts, qDoc.numPages);
  if (!ranges.length) ranges = [{ no: 1, title: '', pages: [1, qDoc.numPages] }];
  const questions = ranges.map((r) => {
    const txt = texts.slice(r.pages[0] - 1, r.pages[1]).join('\n');
    const setsumon = parseSetsumon(txt, r.no);
    say(`  問${r.no}（${r.title || '－'}）p${r.pages[0]}-${r.pages[1]}：設問${setsumon.length}件／解答欄${setsumon.reduce((a, g) => a + g.items.length, 0)}個`);
    return { no: r.no, title: r.title, pages: r.pages, points: 20, setsumon };
  });
  const pdfKeyQ = id + '-q';
  await savePdf(pdfKeyQ, qBytes);
  const maxNo = Math.max(...questions.map((q) => q.no));
  const rule = fmt === 'ap' && maxNo >= 11 ? { ...AP_RULE } : (fmt === 'ap' ? { required: [1], choose: Math.min(4, maxNo - 1), from: questions.map((q) => q.no).filter((n) => n !== 1) } : { required: [], choose: null, from: questions.map((q) => q.no) });
  const set = { id, title, createdAt: Date.now(), timeLimitMin: 150, rule, problemPdf: pdfKeyQ, answerPdf: null, questions };
  await saveSet(set);
  return set;
}

// ---------------- 編集 ----------------
export async function showEditor({ root, setId, onBack, fresh }) {
  const set = await getSet(setId);
  if (!set) return onBack();
  let qDoc = null;
  if (set.problemPdf) { const b = await loadPdf(set.problemPdf); if (b) qDoc = await openPdf(set.problemPdf, b); }
  let dirty = !!fresh;
  const mark = () => (dirty = true);

  const num = (v, cb, attrs = {}) => h('input', { type: 'number', class: 'inp num', value: v ?? '', oninput: (e) => { cb(e.target.value === '' ? null : +e.target.value); mark(); }, ...attrs });
  const txt = (v, cb, attrs = {}) => h('input', { class: 'inp', value: v ?? '', oninput: (e) => { cb(e.target.value); mark(); }, ...attrs });
  const list = (arr) => (arr || []).join(',');
  const parseList = (s) => String(s).split(/[,，、\s]+/).filter(Boolean);

  const body = h('div', {});
  function render() {
    const r = set.rule;
    const head = h('div', { class: 'card form grid' },
      h('label', {}, '問題セット名', txt(set.title, (v) => (set.title = v), { class: 'inp wide' })),
      h('label', {}, '試験時間（分）', num(set.timeLimitMin, (v) => (set.timeLimitMin = v || 150))),
      h('label', {}, '必須問題（カンマ区切り）', txt(list(r.required), (v) => (r.required = parseList(v).map(Number)))),
      h('label', {}, '選択する問題数（空欄＝自由選択）', num(r.choose, (v) => (r.choose = v))),
      h('label', {}, '選択対象の問題（カンマ区切り）', txt(list(r.from), (v) => (r.from = parseList(v).map(Number)))));
    const qs = set.questions.map((q, qi) => renderQ(q, qi));
    body.replaceChildren(head,
      h('div', { class: 'row' },
        h('button', { class: 'btn', onclick: () => { const no = Math.max(0, ...set.questions.map((x) => x.no)) + 1; set.questions.push({ no, title: '', pages: [1, 1], points: 20, setsumon: [] }); mark(); render(); } }, '＋ 問を追加')),
      ...qs);
  }

  function renderQ(q, qi) {
    const thumb = h('div', { class: 'thumb' });
    const items = h('div', {});
    const drawItems = () => {
      items.replaceChildren(...q.setsumon.map((g, gi) => h('div', { class: 'ed-g' },
        h('div', { class: 'row' },
          txt(g.label, (v) => (g.label = v), { class: 'inp short' }),
          h('button', { class: 'mini', onclick: () => { g.items.push({ id: `q${q.no}_${uid()}`, label: '', type: 'choice', options: 'アイウエ'.split(''), answer: '', maxLen: 0 }); mark(); drawItems(); } }, '＋解答欄'),
          h('button', { class: 'mini danger', onclick: () => { q.setsumon.splice(gi, 1); mark(); drawItems(); } }, 'この設問を削除')),
        h('table', { class: 'ed-tbl' },
          h('tr', {}, h('th', {}, 'ラベル'), h('th', {}, '種類'), h('th', {}, '選択肢（カンマ区切り）'), h('th', {}, '字数上限'), h('th', {}, '')),
          g.items.map((it, ii) => h('tr', {},
            h('td', {}, txt(it.label, (v) => (it.label = v), { class: 'inp short' })),
            h('td', {}, h('select', { class: 'inp', onchange: (e) => { it.type = e.target.value; if (['choice', 'multi', 'select'].includes(it.type) && !(it.options || []).length) it.options = 'アイウエ'.split(''); mark(); drawItems(); } },
              Object.entries(TYPES).map(([k, l]) => h('option', { value: k, selected: it.type === k }, l)))),
            h('td', {}, ['choice', 'multi', 'select'].includes(it.type)
              ? h('span', { class: 'row tight' },
                txt(list(it.options), (v) => (it.options = parseList(v)), { class: 'inp' }),
                h('select', { class: 'inp tiny', title: 'ア～の個数', onchange: (e) => { if (e.target.value) { it.options = KANA.slice(0, +e.target.value).split(''); mark(); drawItems(); } } },
                  h('option', { value: '' }, '個数'), [2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 14, 16].map((n) => h('option', { value: n }, `ア～${KANA[n - 1]}`))))
              : h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: it.charset === 'num', onchange: (e) => { it.charset = e.target.checked ? 'num' : ''; mark(); } }), '数字のみ')),
            h('td', {}, ['line', 'text'].includes(it.type) ? num(it.maxLen || null, (v) => (it.maxLen = v || 0)) : ''),
            h('td', {}, h('button', { class: 'mini danger', onclick: () => { g.items.splice(ii, 1); mark(); drawItems(); } }, '削除'))))))));
    };
    drawItems();
    const showThumb = async () => {
      if (!qDoc) return;
      thumb.replaceChildren();
      for (let p = q.pages[0]; p <= Math.min(q.pages[1], q.pages[0] + 3); p++) {
        const cv = h('canvas', { class: 'pdfc' });
        thumb.append(h('div', { class: 'thumb-p' }, cv, h('small', {}, `p${p}`)));
        renderPage(qDoc, p, cv, 170).catch(() => {});
      }
    };
    const reparse = async () => {
      if (!qDoc) return alertBox('PDFのない問題セットでは再解析できません。');
      if (q.setsumon.length && !(await confirmBox('ページ範囲のテキストから設問・解答欄を再推定します。現在の解答欄設定は置き換えられます。よろしいですか？'))) return;
      const texts = [];
      for (let p = q.pages[0]; p <= q.pages[1]; p++) {
        const pg = await qDoc.getPage(p); const tc = await pg.getTextContent();
        texts.push(tc.items.map((i) => i.str + (i.hasEOL ? '\n' : ' ')).join(''));
      }
      q.setsumon = parseSetsumon(texts.join('\n'), q.no); mark(); drawItems();
      toast(`設問${q.setsumon.length}件を推定しました`);
    };
    return h('div', { class: 'card ed-q' },
      h('div', { class: 'row' },
        h('b', { class: 'ed-no' }, '問', num(q.no, (v) => (q.no = v), { class: 'inp num tiny' })),
        txt(q.title, (v) => (q.title = v), { placeholder: '分野（例：情報セキュリティ）' }),
        q.html ? h('span', { class: 'tag' }, 'HTML問題') : h('span', { class: 'row tight' }, 'ページ', num(q.pages[0], (v) => (q.pages[0] = v || 1), { class: 'inp num tiny' }), '～', num(q.pages[1], (v) => (q.pages[1] = v || 1), { class: 'inp num tiny' })),
        h('div', { class: 'grow' }),
        qDoc && !q.html ? h('button', { class: 'mini', onclick: showThumb }, 'ページ確認') : null,
        qDoc && !q.html ? h('button', { class: 'mini', onclick: reparse }, '設問を再解析') : null,
        h('button', { class: 'mini', onclick: () => { q.setsumon.push({ label: `設問${q.setsumon.length + 1}`, items: [] }); mark(); drawItems(); } }, '＋設問'),
        h('button', { class: 'mini danger', onclick: async () => { if (await confirmBox(`問${q.no}を削除しますか？`)) { set.questions.splice(qi, 1); mark(); render(); } } }, '問を削除')),
      thumb, items);
  }

  const doSave = async () => {
    set.questions.sort((a, b) => a.no - b.no);
    await saveSet(set); dirty = false; toast('保存しました');
  };
  root.replaceChildren(h('div', { class: 'page' },
    h('header', { class: 'pg-head sticky' }, h('h2', {}, '問題セットの編集'), h('div', { class: 'grow' }),
      h('button', { class: 'btn primary', onclick: doSave }, '保存'),
      h('button', { class: 'btn', onclick: async () => { if (dirty && !(await confirmBox('保存していない変更があります。保存して戻りますか？', '確認', '保存して戻る', '保存せず戻る'))) return onBack(); if (dirty) await doSave(); onBack(); } }, '戻る')),
    h('p', { class: 'muted' }, '自動推定は目安です。解答欄の数・種類・字数を問題冊子に合わせて確認してください。'),
    body));
  render();
}

async function exportSet(s) {
  const out = { format: 'ap-cbt-set', version: 1, set: s, pdfs: {} };
  for (const k of [s.problemPdf, s.answerPdf].filter(Boolean)) { const b = await loadPdf(k); if (b) out.pdfs[k] = b64encode(b); }
  download(`${s.title.replace(/[\\/:*?"<>|]/g, '_')}.json`, JSON.stringify(out));
}

async function importSetJSON(text) {
  const obj = JSON.parse(text);
  if (obj.format !== 'ap-cbt-set') throw new Error('形式が違います');
  const s = obj.set;
  const newId = uid();
  const remap = {};
  for (const [k, v] of Object.entries(obj.pdfs || {})) { const nk = newId + '-' + k.split('-').pop(); remap[k] = nk; await savePdf(nk, b64decode(v)); }
  s.id = newId; s.builtin = false; s.createdAt = Date.now();
  s.problemPdf = s.problemPdf ? remap[s.problemPdf] : null;
  s.answerPdf = s.answerPdf ? remap[s.answerPdf] : null;
  await saveSet(s);
}

export { dialog };
