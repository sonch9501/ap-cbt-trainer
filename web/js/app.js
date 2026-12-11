import { h, $, uid, fmtTime, fmtDate, dialog, alertBox, confirmBox, toast } from './util.js';
import * as store from './store.js';
import { SAMPLE_SET } from './sample.js';
import { runExam } from './exam.js';
import { showManager } from './editor.js';

const root = $('#app');
let settings;

async function boot() {
  settings = await store.loadSettings();
  const existing = await store.getSet(SAMPLE_SET.id);
  if (!existing) await store.saveSet(SAMPLE_SET);
  settings.loggedIn ? showTop() : showLogin();
}

// ---------- ログイン ----------
function showLogin() {
  const id = h('input', { class: 'inp', value: 'AP' + String(Math.floor(Math.random() * 1e7)).padStart(7, '0') });
  const pw = h('input', { class: 'inp', type: 'password', value: 'password' });
  const login = async () => {
    const ok = await confirmBox(`受験者氏名：${settings.name}\n\nご本人の氏名で間違いなければ［OK］を押してください。`, '氏名確認', 'OK', 'キャンセル');
    if (!ok) return;
    settings.loggedIn = true; await store.saveSettings(settings); showTop();
  };
  root.replaceChildren(h('div', { class: 'login' },
    h('div', { class: 'login-box' },
      h('div', { class: 'login-title' }, 'CBT 試験システム（練習用）'),
      h('label', {}, 'ユーザID', id),
      h('label', {}, 'パスワード', pw),
      h('button', { class: 'btn primary wide', onclick: login }, 'Log in'),
      h('p', { class: 'muted small' }, '本番ではログイン情報シートのIDとパスワードを入力します。練習用のため任意の値で入れます。'))));
}

// ---------- 試験一覧 ----------
async function showTop() {
  const sets = await store.listSets();
  const sess = await store.loadSession();
  const rows = sets.map((s) => h('tr', {},
    h('td', {}, h('div', { class: 'set-t' }, s.title), h('div', { class: 'muted small' }, ruleText(s))),
    h('td', {}, `${s.timeLimitMin}分`),
    h('td', {}, h('button', { class: 'btn primary', onclick: () => startFlow(s) }, '受験する'))));
  root.replaceChildren(h('div', { class: 'page top' },
    h('header', { class: 'topbar' }, h('b', {}, '試験一覧'), h('div', { class: 'grow' }),
      h('span', { class: 'muted' }, settings.name, ' さん'),
      h('button', { class: 'btn', onclick: () => showManager({ root, onBack: showTop }) }, '問題セット管理'),
      h('button', { class: 'btn', onclick: showSettings }, '設定'),
      h('button', { class: 'btn', onclick: async () => { settings.loggedIn = false; await store.saveSettings(settings); showLogin(); } }, 'ログアウト')),
    h('div', { class: 'notice-top' },
      h('b', {}, '注意事項'),
      h('ul', {},
        h('li', {}, '受験する試験の右側にある［受験する］ボタンを押すと試験を開始します。'),
        h('li', {}, '試験開始時に問題選択画面が表示されます。必須問題を含めて選択し、［選択］ボタンを押してください。'),
        h('li', {}, '試験中はキーボードでのコピー・貼り付けはできません（設定で変更可能）。メモ・電卓は画面上の機能を使ってください。'))),
    sess ? h('div', { class: 'card resume' }, h('b', {}, '中断した試験があります：'), ` ${sess.setTitle}（残り ${fmtTime(sess.remainingSec)}）`,
      h('button', { class: 'btn primary', onclick: () => resume(sess) }, '再開する'),
      h('button', { class: 'btn', onclick: async () => { if (await confirmBox('中断データを破棄しますか？')) { await store.clearSession(); showTop(); } } }, '破棄')) : null,
    h('table', { class: 'tbl exams' }, h('tr', {}, h('th', {}, '試験名'), h('th', {}, '試験時間'), h('th', {}, '')), rows)));
}

function ruleText(s) {
  const r = s.rule;
  if (r.choose == null) return `全${s.questions.length}問から自由選択`;
  return `問${r.required.join('・')}必須＋${r.from.length}問中${r.choose}問選択（解答${r.required.length + r.choose}問）`;
}

async function startFlow(set) {
  const sess = await store.loadSession();
  if (sess && !(await confirmBox('中断中の試験データは破棄されます。新しく開始しますか？'))) return;
  const min = h('input', { class: 'inp num', type: 'number', value: 30, min: 1 });
  const mode = await dialog({
    title: '受験モードの選択',
    body: h('div', {},
      h('p', {}, h('b', {}, '本番モード'), `：試験時間${set.timeLimitMin}分、規定どおりの問題選択で受験します。`),
      h('p', {}, h('b', {}, '演習モード'), '：問題を自由に選び、時間を指定して練習します（1問30分目安）。'),
      h('label', { class: 'row tight' }, '演習モードの時間（分）', min)),
    buttons: [{ label: '本番モード', value: 'exam', cls: 'primary' }, { label: '演習モード', value: 'practice' }, { label: 'キャンセル', value: null }],
  });
  if (!mode) return;
  const ime = await chooseIme();
  if (!ime) return;
  const limit = (mode === 'exam' ? set.timeLimitMin : Math.max(1, +min.value || 30)) * 60;
  const now = Date.now();
  const state = {
    id: uid(), setId: set.id, setTitle: set.title, mode,
    rule: mode === 'exam' ? set.rule : { required: [], choose: null, from: set.questions.map((q) => q.no) },
    timeLimitSec: limit, startedAt: now, endsAt: now + limit * 1000, remainingSec: limit,
    selected: [], cur: null, answers: {}, review: {}, markers: {}, memo: '', ime,
  };
  await store.saveSession(state);
  enterExam(set, state);
}

async function resume(sess) {
  const set = await store.getSet(sess.setId);
  if (!set) { await alertBox('問題セットが見つかりません。'); await store.clearSession(); return showTop(); }
  sess.endsAt = Date.now() + sess.remainingSec * 1000;
  enterExam(set, sess);
}

function enterExam(set, state) {
  runExam({
    root, set, settings, state,
    onFinish: async (att) => {
      if (!att) return showTop();
      showEnd(set, att);
    },
  });
}

// ---------- 文字入力方式の選択 ----------
function chooseIme() {
  return new Promise((resolve) => {
    let v = settings.ime || 'romaji';
    const trial = h('input', { class: 'inp wide', placeholder: 'ここで試し入力をしてください（例：おうようじょうほう）' });
    const opt = (val, label) => h('label', { class: 'ime-opt' }, h('input', { type: 'radio', name: 'ime', checked: v === val, onchange: () => (v = val) }), label);
    root.replaceChildren(h('div', { class: 'page center' },
      h('div', { class: 'card ime' },
        h('h3', {}, '文字入力方式の選択'),
        h('p', {}, '試験で使用する文字入力方式を選択し、入力欄で試し入力をしてください。試験中の切り替えはメモ画面から行えます。'),
        h('div', { class: 'row' }, opt('romaji', 'ローマ字入力'), opt('kana', 'かな入力')),
        trial,
        h('p', { class: 'muted small' }, '※Macの入力方式自体はOSの設定に従います。この画面は本番の手順を再現するためのものです。'),
        h('div', { class: 'row' },
          h('button', { class: 'btn primary', onclick: async () => { settings.ime = v; await store.saveSettings(settings); resolve(v); } }, '試験を開始する'),
          h('button', { class: 'btn', onclick: () => { resolve(null); showTop(); } }, '戻る')))));
    trial.focus();
  });
}

// ---------- 試験終了 ----------
function showEnd(set, att) {
  const items = att.selected.flatMap((no) => (set.questions.find((q) => q.no === no)?.setsumon || []).flatMap((g) => g.items));
  const done = items.filter((it) => { const v = att.answers[it.id]; return Array.isArray(v) ? v.length : v != null && String(v).trim() !== ''; }).length;
  root.replaceChildren(h('div', { class: 'page center' },
    h('div', { class: 'card ime' },
      h('h3', {}, att.autoEnded ? '試験時間が終了しました' : '試験を終了しました'),
      h('p', {}, set.title),
      h('p', {}, `解答した問題：${att.selected.map((n) => '問' + n).join('・') || 'なし'}`),
      h('p', {}, `使用時間：${fmtTime(att.usedSec)} ／ ${fmtTime(att.timeLimitSec)}`),
      h('p', {}, `解答欄：${done} ／ ${items.length} 入力済み`),
      h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: showTop }, '試験一覧へ戻る')))));
}

// ---------- 設定 ----------
function showSettings() {
  const name = h('input', { class: 'inp', value: settings.name });
  const strict = h('input', { type: 'checkbox', checked: settings.strictKeys });
  root.replaceChildren(h('div', { class: 'page' },
    h('header', { class: 'pg-head' }, h('h2', {}, '設定'), h('div', { class: 'grow' }), h('button', { class: 'btn', onclick: showTop }, '戻る')),
    h('div', { class: 'card form' },
      h('label', {}, '受験者氏名（氏名確認に表示）', name),
      h('label', { class: 'chk' }, strict, '試験中のキーボードでのコピー・貼り付け・右クリックを禁止する（本番再現）'),
      h('p', { class: 'muted small' }, `保存先：${store.isNative ? 'Macアプリ内（~/Library/Application Support/APCBTTrainer）' : store.persistent ? 'このブラウザ（IndexedDB）' : '一時保存（このブラウザでは保存できないため、ページを閉じると消えます）'}`),
      h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: async () => { settings.name = name.value || settings.name; settings.strictKeys = strict.checked; await store.saveSettings(settings); toast('保存しました'); showTop(); } }, '保存')))));
}

boot().catch((e) => { console.error(e); root.textContent = '起動に失敗しました：' + e.message; });
