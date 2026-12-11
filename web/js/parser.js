// IPA 科目B 問題冊子・解答例PDFのテキストから構造を推定する（あくまで初期値。編集画面で修正可能）
import { normalize, squash, uid } from './util.js';

export const KANA = 'アイウエオカキクケコサシスセソタチツテトナニヌネノ';

// 問題冊子：各問の開始ページを検出
export function detectQuestionStarts(texts) {
  const starts = [];
  let lastNo = 0;
  texts.forEach((t, i) => {
    const s = squash(t);
    const re = /問(\d{1,2})(?!\d)([^。\n]{0,60}?)次の記述を読んで/g;
    let m;
    while ((m = re.exec(s))) {
      const no = +m[1];
      if (no > lastNo && no <= 20) {
        starts.push({ no, page: i + 1, title: guessTitle(m[2]) });
        lastNo = no;
      }
    }
  });
  return starts;
}

function guessTitle(s) {
  const m = /^(.*?)に(?:関する|ついての)?$/.exec(s) || /^(.*?)に関する/.exec(s);
  const t = (m ? m[1] : s).replace(/^[\s　]+/, '');
  return t.slice(0, 30);
}

export function buildRanges(starts, numPages) {
  return starts.map((st, i) => ({
    no: st.no,
    title: st.title,
    pages: [st.page, i + 1 < starts.length ? starts[i + 1].page - 1 : numPages],
  }));
}

// ページ範囲のテキストから設問・解答欄を推定
export function parseSetsumon(rawText, qno) {
  let text = normalize(rawText)
    .replace(/[\[［【〔]\s*設\s*問\s*(\d+)\s*[\]］】〕]/g, '\n〔設問$1〕')
    .replace(/[（]/g, '(').replace(/[）]/g, ')');
  const first = text.indexOf('〔設問');
  if (first < 0) return [];
  text = text.slice(first);
  const parts = text.split(/〔設問(\d+)〕/).slice(1);
  const groups = [];
  for (let i = 0; i < parts.length; i += 2) {
    const sno = parts[i];
    const body = parts[i + 1] || '';
    const subs = splitSubs(body);
    const items = [];
    for (const sub of subs) items.push(...itemsFromStatement(sub.label, sub.text, qno, sno));
    if (items.length === 0) items.push(mkItem(qno, sno, '', 'text', { maxLen: 0 }));
    groups.push({ label: '設問' + sno, items });
  }
  return groups;
}

function splitSubs(body) {
  // (1) (2) … で分割。行頭またはスペース直後の (n) のみ
  const re = /(?:^|\n|\s)\((\d{1,2})\)\s*/g;
  const idx = [];
  let m, expect = 1;
  while ((m = re.exec(body))) {
    if (+m[1] === expect) { idx.push({ n: +m[1], at: m.index, end: re.lastIndex }); expect++; }
  }
  if (idx.length < 2 && !(idx.length === 1 && idx[0].at < 20)) return [{ label: '', text: body }];
  return idx.map((x, k) => ({ label: `(${x.n})`, text: body.slice(x.end, k + 1 < idx.length ? idx[k + 1].at : body.length) }));
}

function mkItem(qno, sno, label, type, extra = {}) {
  return { id: `q${qno}s${sno}_${uid()}`, label, type, options: [], answer: '', maxLen: 0, ...extra };
}

function countOptions(raw) {
  // 「ア」「イ」…がラベルとして連続して出現する数
  const t = normalize(raw);
  let n = 0;
  for (const k of KANA) {
    const re = new RegExp(`(^|[\\s　\\n])${k}(?=[\\s　\\n]|$)`);
    if (re.test(t)) n++; else break;
  }
  if (n >= 2) return n;
  n = 0;
  for (const k of KANA) { if (t.includes(k)) n++; else break; }
  return n >= 3 ? Math.min(n, 10) : 4;
}

function blanksOf(s) {
  // 「本文中の a ～ d に入れる」「a，b に入れる」等
  const seg = [];
  const re = /([a-z](?:[～,，、]|及び|又は|[a-z])*)に入れ/g;
  let m;
  while ((m = re.exec(s))) seg.push(m[1]);
  const letters = [];
  for (const g of seg) {
    const r = /([a-z])～([a-z])/g;
    let mm, used = g;
    while ((mm = r.exec(g))) {
      for (let c = mm[1].charCodeAt(0); c <= mm[2].charCodeAt(0); c++) letters.push(String.fromCharCode(c));
      used = used.replace(mm[0], '');
    }
    for (const c of used.match(/[a-z]/g) || []) letters.push(c);
  }
  return [...new Set(letters)].sort();
}

const NUMS = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 1: 1, 2: 2, 3: 3, 4: 4, 5: 5 };

function itemsFromStatement(subLabel, raw, qno, sno) {
  const s = squash(raw);
  const pre = subLabel ? subLabel + ' ' : '';
  const isChoice = /記号で答え|解答群/.test(s);
  const isMulti = /(?:全て|すべて)選/.test(s);
  const lim = /(\d+)字以内/.exec(s);
  const maxLen = lim ? +lim[1] : 0;
  const blanks = blanksOf(s);
  const opts = isChoice ? KANA.slice(0, countOptions(raw)).split('') : [];

  if (blanks.length) {
    return blanks.map((b) => isChoice
      ? mkItem(qno, sno, pre + b, 'choice', { options: opts })
      : mkItem(qno, sno, pre + b, maxLen ? 'text' : 'line', { maxLen }));
  }
  if (isChoice) return [mkItem(qno, sno, subLabel, isMulti ? 'multi' : 'choice', { options: opts })];

  const multi = /([一二三四五2-5])つ(?:挙げ|答え|述べ|示せ|書け)/.exec(s);
  const type = maxLen && maxLen > 15 ? 'text' : 'line';
  if (multi) {
    const n = NUMS[multi[1]] || 2;
    return Array.from({ length: n }, (_, k) => mkItem(qno, sno, `${pre}${'①②③④⑤'[k]}`, type, { maxLen }));
  }
  return [mkItem(qno, sno, subLabel, type, { maxLen })];
}

// 解答例PDF：問ごとのテキストと開始ページ
export function splitAnswerTexts(texts) {
  const res = {};
  const joined = [];
  texts.forEach((t, i) => joined.push({ page: i + 1, s: normalize(t) }));
  let cur = null;
  for (const { page, s } of joined) {
    const re = /問\s*(\d{1,2})(?!\d)/g;
    let m, lastIdx = 0;
    while ((m = re.exec(s))) {
      const no = +m[1];
      const after = squash(s.slice(m.index, m.index + 40));
      const looksHeader = /出題趣旨|^問\d{1,2}(?!\d)$|^問\d{1,2}(?!\d)設問/.test(after) || /出題趣旨/.test(squash(s.slice(m.index, m.index + 120)));
      if (looksHeader && (!cur || no > cur.no)) {
        if (cur) cur.text += s.slice(lastIdx, m.index);
        cur = res[no] = { no, page, text: '' };
        lastIdx = m.index;
      }
    }
    if (cur) cur.text += s.slice(lastIdx) + '\n';
  }
  return res;
}

// 解答例テキストから記号解答を推定して埋める
export function autofillAnswers(question, ansText) {
  if (!ansText) return 0;
  const t = normalize(ansText).replace(/[（]/g, '(').replace(/[）]/g, ')');
  const segs = {};
  const parts = t.split(/設問\s*(\d+)/);
  for (let i = 1; i < parts.length; i += 2) segs[parts[i]] = (segs[parts[i]] || '') + parts[i + 1];
  let filled = 0;
  for (const g of question.setsumon) {
    const sno = g.label.replace(/\D/g, '');
    const seg = segs[sno];
    if (!seg) continue;
    for (const it of g.items) {
      if (it.answer || it.type === 'text') continue;
      const letter = (it.label.match(/[a-z]$/) || [])[0];
      const sub = (it.label.match(/\((\d+)\)/) || [])[1];
      const area = sub ? (seg.split(new RegExp(`\\(${sub}\\)`))[1] || '').split(/\(\d+\)/)[0] : seg;
      let m;
      if (letter && it.type === 'line') {
        m = new RegExp(`(?:^|[\\s　])${letter}[\\s　]+([^\\n]+?)[\\s　]*$`, 'm').exec(area);
      } else if (letter) {
        m = new RegExp(`(?:^|[\\s　])${letter}[\\s　]+([${KANA}])(?=[\\s　,，、]|$)`, 'm').exec(area);
      } else if (it.type === 'multi') {
        const mm = new RegExp(`^[\\s　]*([${KANA}](?:[\\s　]*[,，、][\\s　]*[${KANA}])*)(?=[\\s　]|$)`, 'm').exec(area);
        if (mm) m = [mm[0], mm[1].split(/[\s　,，、]+/).filter(Boolean).join(',')];
      } else if (it.type === 'choice' || it.type === 'select') {
        m = new RegExp(`^[\\s　]*([${KANA}])(?=[\\s　]|$)`, 'm').exec(area);
      }
      if (m) { it.answer = m[1].trim(); filled++; }
    }
  }
  return filled;
}
