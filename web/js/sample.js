// 動作確認用のオリジナルサンプル問題（IPAの過去問ではありません）
const B = (x) => `<span class="blank">${x}</span>`;
const U = (n, x) => `<span class="ul">${x}</span><sup>${n}</sup>`;

export const SAMPLE_SET = {
  id: 'sample-v1',
  builtin: true,
  title: 'サンプル（オリジナル問題・操作練習用）',
  createdAt: 0,
  timeLimitMin: 45,
  passScore: 60,
  rule: { required: [1], choose: 1, from: [2, 3] },
  problemPdf: null,
  answerPdf: null,
  questions: [
    {
      no: 1, title: '情報セキュリティ', points: 20,
      html: `<h3>問1　情報セキュリティに関する次の記述を読んで，設問に答えよ。</h3>
<p>K社は，社員約300名の部品卸売業者である。K社では，営業担当者が社外から社内の販売管理システムを利用するために，VPN装置を介したリモートアクセスを許可している。VPN装置の認証は利用者IDとパスワードによって行っている。</p>
<p>ある日，VPN装置の脆弱性情報が製品ベンダーから公表された。情報システム課のL主任は，ベンダーが公開した修正プログラムを直ちに適用するとともに，VPN装置のログを確認した。その結果，同一の送信元IPアドレスから，多数の利用者IDに対して少数のよく使われるパスワードを順に試す通信が記録されていた。この攻撃は ${B('a')} 攻撃と呼ばれる。</p>
<p>L主任は，<span class="ul">認証方式の強化</span><sup>①</sup>を検討した。また，VPN装置へのログイン試行を監視する仕組みとして，ログを集約・相関分析する ${B('b')} の導入を課長に提案した。</p>
<p>さらに，社員が利用する端末については，マルウェア感染後の挙動を検知し，端末の隔離などの対応を支援する ${B('c')} を導入することにした。</p>
<h4>〔設問1〕</h4>
<p>本文中の ${B('a')} ～ ${B('c')} に入れる適切な字句を解答群の中から選び，記号で答えよ。</p>
<table class="choices"><tr><td>ア　EDR</td><td>イ　IDS</td><td>ウ　SIEM</td></tr><tr><td>エ　WAF</td><td>オ　パスワードスプレー</td><td>カ　リバースブルートフォース</td></tr></table>
<h4>〔設問2〕</h4>
<p>本文中の下線①について，パスワード以外に追加すべき認証要素の例を一つ挙げ，30字以内で答えよ。</p>
<h4>〔設問3〕</h4>
<p>VPN装置の修正プログラム適用前に攻撃者が侵入していた可能性を考慮した場合，L主任が追加で確認すべき事項として適切なものを解答群の中から全て選び，記号で答えよ。</p>
<table class="choices"><tr><td>ア　VPN装置に未知のアカウントが作成されていないか</td></tr><tr><td>イ　販売管理システムの画面デザインが統一されているか</td></tr><tr><td>ウ　VPN接続後に内部サーバへの不審な通信がないか</td></tr><tr><td>エ　社員の年次有給休暇の取得状況</td></tr></table>`,
      setsumon: [
        { label: '設問1', items: [
          { id: 's1q1a', label: 'a', type: 'choice', options: 'アイウエオカ'.split(''), answer: 'オ' },
          { id: 's1q1b', label: 'b', type: 'choice', options: 'アイウエオカ'.split(''), answer: 'ウ' },
          { id: 's1q1c', label: 'c', type: 'choice', options: 'アイウエオカ'.split(''), answer: 'ア' },
        ] },
        { label: '設問2', items: [
          { id: 's1q2', label: '', type: 'text', maxLen: 30, answer: 'スマートフォンアプリによるワンタイムパスワードを用いる。' },
        ] },
        { label: '設問3', items: [
          { id: 's1q3', label: '', type: 'multi', options: 'アイウエ'.split(''), answer: 'ア,ウ' },
        ] },
      ],
    },
    {
      no: 2, title: 'プログラミング', points: 20,
      html: `<h3>問2　プログラミングに関する次の記述を読んで，設問に答えよ。</h3>
<p>整数の配列 A（要素番号は1から始まる，要素数 n）を昇順に整列する挿入ソートの関数 insertionSort を次に示す。</p>
<pre class="code">○insertionSort(整数型の配列: A)
  整数型: i, j, key
  for (i を 2 から A の要素数 まで 1 ずつ増やす)
    key ← A[i]
    j ← i − 1
    while (j ≧ 1 and ${B('a')})
      A[j + 1] ← A[j]
      j ← j − 1
    endwhile
    ${B('b')} ← key
  endfor</pre>
<p>この関数の最悪時の比較回数のオーダーは ${B('c')} である。</p>
<h4>〔設問1〕</h4>
<p>プログラム中の ${B('a')}，${B('b')} に入れる適切な字句を答えよ。</p>
<h4>〔設問2〕</h4>
<p>本文中の ${B('c')} に入れる適切な字句を解答群の中から選び，記号で答えよ。</p>
<table class="choices"><tr><td>ア　O(log n)</td><td>イ　O(n)</td><td>ウ　O(n log n)</td><td>エ　O(n<sup>2</sup>)</td></tr></table>
<h4>〔設問3〕</h4>
<p>A = {5, 2, 4, 1} に対して insertionSort を実行したとき，A[j + 1] ← A[j] が実行される回数を答えよ。</p>`,
      setsumon: [
        { label: '設問1', items: [
          { id: 's2q1a', label: 'a', type: 'line', maxLen: 20, answer: 'A[j] > key' },
          { id: 's2q1b', label: 'b', type: 'line', maxLen: 20, answer: 'A[j + 1]' },
        ] },
        { label: '設問2', items: [
          { id: 's2q2c', label: 'c', type: 'choice', options: 'アイウエ'.split(''), answer: 'エ' },
        ] },
        { label: '設問3', items: [
          { id: 's2q3', label: '', type: 'line', maxLen: 3, charset: 'num', answer: '5' },
        ] },
      ],
    },
    {
      no: 3, title: 'ネットワーク', points: 20,
      html: `<h3>問3　ネットワークに関する次の記述を読んで，設問に答えよ。</h3>
<p>M社では，本社LANのアドレスとして 192.168.10.0/24 を使用している。今回，フロアの増設に伴い，このネットワークを四つの同じ大きさのサブネットに分割することにした。分割後のサブネットマスクは ${B('a')} であり，各サブネットで端末に割り当てられるアドレスは最大 ${B('b')} 個である。</p>
<p>また，端末へのIPアドレスの割当てには ${B('c')} を使用し，<span class="ul">ルータでリレーエージェント機能を有効にする</span><sup>①</sup>。</p>
<h4>〔設問1〕</h4>
<p>本文中の ${B('a')}，${B('b')} に入れる適切な数値を答えよ。</p>
<h4>〔設問2〕</h4>
<p>本文中の ${B('c')} に入れる適切な字句を解答群の中から選び，記号で答えよ。</p>
<table class="choices"><tr><td>ア　ARP</td><td>イ　DHCP</td><td>ウ　DNS</td><td>エ　NTP</td></tr></table>
<h4>〔設問3〕</h4>
<p>本文中の下線①が必要となる理由を，40字以内で述べよ。</p>`,
      setsumon: [
        { label: '設問1', items: [
          { id: 's3q1a', label: 'a', type: 'line', maxLen: 15, answer: '255.255.255.192' },
          { id: 's3q1b', label: 'b', type: 'line', maxLen: 3, charset: 'num', answer: '62' },
        ] },
        { label: '設問2', items: [
          { id: 's3q2c', label: 'c', type: 'select', options: 'アイウエ'.split(''), answer: 'イ' },
        ] },
        { label: '設問3', items: [
          { id: 's3q3', label: '', type: 'text', maxLen: 40, answer: 'DHCPのブロードキャストは異なるサブネットにルータを越えて届かないから' },
        ] },
      ],
    },
  ],
};

export const AP_RULE = { required: [1], choose: 4, from: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11] };
