# ap-cbt-trainer

応用情報技術者試験 科目B（CBT方式）の画面を再現した練習用Webアプリ（採点機能なし）。

- 公開版（artifact）: AP科目B CBTトレーナー
- `web/` … ブラウザ版の本体（公開中の artifact と同じファイル）
- Mac版（SwiftUI/WKWebView の Xcode プロジェクト `mac/`）は当時 zip で渡したもので、ここには含まれていない

## 起動
`起動.command` をダブルクリック → http://127.0.0.1:8770 が開く。
（ES Modules を使うので file:// では動かない。必ずローカルサーバー経由で開く）

## 補足
- データはブラウザの IndexedDB（apcbt）に保存。公開版とローカル版では保存先が別
- pdf.js は 4.10.38（legacy build）を vendor/pdfjs に同梱
