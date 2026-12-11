<div align="center">

# AP CBT Trainer

**本番の CBT 画面に、試験当日より前に慣れておく。**

**応用情報技術者試験 科目B** の CBT（コンピュータ試験）画面をブラウザで再現した練習用シミュレーターです。<br>
IPA 公開の問題冊子 PDF を取り込んで、本番と同じタイマー・マーカー・メモ・電卓で演習できます。

[English](README.md) · [日本語](README.ja.md)

![No install](https://img.shields.io/badge/install-none-brightgreen)
![Vanilla JS](https://img.shields.io/badge/vanilla-JavaScript-F7DF1E?logo=javascript&logoColor=black)
![Offline](https://img.shields.io/badge/works-offline-blue)
![Data](https://img.shields.io/badge/data-stays%20in%20your%20browser-555)

<img src="docs/assets/exam.png" alt="マーカー・解答欄・電卓を表示した試験画面" width="900">

</div>

---

## なぜ必要？

CBT 方式になってから、**問題を解くだけでなく、時間に追われながら画面を操作する** 試験になりました。
問題文に線を引く、問題を行き来する、「後で見直す」を付ける、画面上の電卓を使う、字数制限つきの記述を入力する——
どれも当日はじめて触ると、それだけで時間を失います。

紙の過去問 PDF ではこの操作は練習できません。**AP CBT Trainer なら練習できます。**

## 主な機能

- 🖥️ **本番どおりの流れ** — ログイン → 氏名確認 → 文字入力方式 → 試験一覧 → 問題選択（問1必須＋選択） → 試験 → 終了
- ⏱️ **残り時間タイマー**（時間切れで自動終了）。**本番モード**（規定の時間・選択ルール）と **演習モード**（問題を自由に選び、時間も指定）
- 🖍️ 問題文に直接引ける **マーカー**（赤・青・黄、消しゴム、太さ）
- 🧮 **電卓**、📝 **メモ**、🔍 拡大縮小、◐ **白黒反転**
- 🪟 **問題（別画面）**、**解答状況** 一覧、**後で見直す**
- ✍️ 選択ボタン・複数選択・プルダウン・1行／複数行記述（文字数カウンター付き）など全解答形式
- 🚫 本番と同じ **キーボードでのコピー・貼り付け・右クリック禁止**（設定で解除可。画面上のカット／コピー／ペーストを使用）
- 📄 **PDF 取り込み** — 問題冊子 PDF を選ぶと、問題のページ範囲と解答欄を自動推定。編集画面で微調整
- 💾 ブラウザ（IndexedDB）に保存。問題セットは JSON で書き出し・取り込み
- 🧪 **オリジナルのサンプル問題** 付きで、すぐに全機能を試せる

| 問題選択 | 試験画面 |
|---|---|
| <img src="docs/assets/select.png" alt="問題選択ダイアログ"> | <img src="docs/assets/exam.png" alt="試験画面"> |

## クイックスタート

ビルド不要・依存なし。ローカルの Web サーバーだけあれば動きます（ES Modules のため `file://` では開けません）。

```bash
git clone https://github.com/sonch9501/ap-cbt-trainer.git
cd ap-cbt-trainer/web
python3 -m http.server 8770
# http://127.0.0.1:8770 を開く
```

Mac なら **`起動.command`** をダブルクリックするだけです。

ログイン画面のユーザID・パスワードは任意の値で入れます（流れを練習するためのものです）。

## 過去問で練習する

1. [IPA のサイト](https://www.ipa.go.jp/shiken/mondai-kaiotu/index.html) から科目B（午後）の問題冊子 PDF をダウンロード
2. **問題セット管理 →「PDFから問題セットを作成」** でファイルを選ぶ
3. 編集画面で、推定された問題と解答欄を確認して保存

PDF は [PDF.js](https://mozilla.github.io/pdf.js/) で手元で表示します。どこにもアップロードされません。

## 設計方針

- **採点機能はあえて無し。** 目的は操作と時間配分に慣れること。終了画面には、解答した問題・使用時間・入力済みの解答欄数を表示します。
- **依存ゼロ**（同梱の PDF.js 4.10.38 のみ）。素の HTML / CSS / JavaScript モジュールです。

## ファイル構成

```text
web/
├── index.html
├── css/app.css
└── js/
    ├── app.js       # 画面遷移：ログイン・試験一覧・設定
    ├── exam.js      # 試験画面：タイマー・マーカー・電卓・メモ・解答
    ├── editor.js    # 問題セットの編集
    ├── parser.js    # PDF → 問題・解答欄の推定
    ├── pdf.js       # PDF.js ラッパー
    ├── store.js     # IndexedDB 保存
    ├── widgets.js   # 解答欄の部品
    └── sample.js    # オリジナルのサンプル問題
```

## コントリビュート

本番の CBT 画面との違いの報告は特に歓迎です。
試験対策の役に立ったら ⭐ をお願いします。ほかの受験者にも届きやすくなります。

## 免責事項

本プロジェクトは個人による非公式のものであり、**IPA（独立行政法人情報処理推進機構）とは一切関係ありません**。
このリポジトリに IPA の試験問題は含まれていません。同梱のサンプル問題はオリジナルです。
画面は公開されている CBT の案内をもとに再現したもので、実際の試験と異なる場合があります。
