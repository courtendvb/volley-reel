# チーム専用の機能（src/internal）

アプリは 1 つ（SyncScout Video Editor）。そのなかに、**許可したアカウントだけ**に出す機能がある。
ほかの人には販売しているアプリと同じに見え、こうした機能があることも表示しない。

コードはアプリに入っている（このリポジトリも公開）。そのため、狙って中を書き換えれば開けられる。
守っているのは「ふつうに使う人には出ない」ところまで。知られて困るものは、ここに置かない。

## 機能

| 機能 | コード |
|---|---|
| データスライド「サーブの狙い」（T） | `serveTargetBoard.ts`、`BoardDialogParts.tsx` の `ServeTargetHint` |
| データスライド「アタックディレクション」（D） | `attackBoard.ts`、`BoardDialogParts.tsx` の `AttackOptions` |
| 分析「得点率・ミス率」 | `pointError.ts`、`PointErrorReport.tsx` |
| 分析「ブロック」: 相手のアタックを、対象チームの選手が前衛にいたときの成績（打数・K%・Eff）で、全アタックと攻撃の種類（10 本以上）ごとに | `blockReport.ts`、`BlockView.tsx` |
| 分析「ブロック位置」: アタックについて、トス時の 3 人と跳んだブロッカーが、ネットのどこにいたか（左右の位置）を映像から読み取る。守る側の前衛の 3 人は、スカウトの時刻の 2 秒前から 2.5 秒後まで映像のコートに円も出して追う（ネット際にいる間はネットから 0.5m の線の上を左右に動き、ネットから下がった選手は 8m まで追って足元に円を置く。跳んだ人はブロックの前後 0.6 秒はネット際とする）。ネットに沿って 3 人は入れ替わらないものとして、左右の順を保って割り当て、隠れた間は前後に見えた位置の間を破線の円にする。ブロックのフレームで高く上がった人は跳んだ瞬間から濃くし、残りは薄くする。跳んだ人数はスカウトの枚数に合わせる（どのアタックにもブロックがある前提で、枚数が 0 や未記入でも最低 1 人。上がった人が見えなければアタックしたゾーンに最も近い人。ホールブロックの 4 は 2 枚。3 枚なら 3 人とも。2 枚で上がった人が足りないか両端の 2 人になったときは、上がった人を含む隣り合う 2 人のうち、アタックしたゾーンに近い方）。コートの確認が済んだ試合は自動で読む（下のレセプション位置と同じ）。まだのアタックは 20 秒前に読み始める。毎秒 10 コマで読み、アタックごとに 1 ファイル（`blocker/<試合>.frames/`）に残す（書き出しには入らない）、円・印・ラベルは「表示」タブで選ぶ。モデルの読み取りはレセプションと 1 本の順番待ちにまとめ、画面で待っているコマを先にする（`modelThread.ts`）。モデルはグラフィックチップ（DirectML）で動かし、使えない PC では CPU に戻る（`VR_MODEL_CPU=1` で CPU に決める）。次のアタックの映像の取り出しは、いまのアタックの検出と重ねる。モデル（YOLOX-s）と ONNX Runtime はレセプション位置と同じくインストーラーに入る（Intel Mac は出ない）。開発版は PC の `C:/video/blocker-spots`（`VR_BLOCK_DIR` で変えられる）にあるときだけ出る | `blockSpots.ts`・`blockDetect.ts`・`blockJob.ts`、`BlockSpotsView.tsx`・`BlockNet.tsx`・`BlockSpotsMarks.tsx`・`BlockMarkSettings.tsx`・`useBlockSpots.ts` |
| 分析「時系列の配分」: 対象チームの攻撃を、セットごとにプレーした順に（スコア・ローテ・レセプションの評価とゾーン・セッター・セッターコール・攻撃コンビ・打った人・結果）。打った人をクリックでそのトスとアタックを一覧に出す | `chronoDist.ts`、`ChronoDistView.tsx` |
| 分析「アタック詳細」: アタックコード P1 と P2、P4 と P5 を足して 1 つ（P1+P2・P4+P5）にする。ポジ率もここだけ | `comboMerge.ts`、`AnalysisDialog.tsx` の `AttackDetail` |
| ポッシビリティー（Poss）のすべて: マッチレポートのサーブ欄「Poss」（画面と PDF）、プレー一覧の **P**、チーム比較の「POSS%」「POSSIBILITY/SET」 | `shared/reportHtml.ts` の `poss`、`MatchReportDialog.tsx`、`PlayList.tsx`、`shared/compare.ts` の `internal`（`rowsFor`） |
| マッチレポートのサーブ欄「Idx」（サーブインデックス。Poss の右、BP% の左。画面と PDF） | `shared/reportHtml.ts` の `poss`、`MatchReportDialog.tsx` |
| 分析「サーブの効果」の「Idx」（サーブインデックス） | `AnalysisDialog.tsx` の `Serves` |
| 「資料を作る」のサーブの資料の「Idx」（サーブインデックス。画面・PDF・Excel） | `shared/serveScoutHtml.ts`・`serveScoutXlsx.ts` の `withIdx` |
| データスライド「ローテーション」の左下の **CALL A**（KA と KC）と **CALL B**（KB と KQ）: # + ! レセプションのあとの配分。セッターがこれらのコールを使っているときだけ | `shared/rotationBoard.ts` の `CALL_GROUPS`・`callGroupTable` |
| 「資料を作る」の**セッター**の資料（「サーブ」「アタック」「ローテーション」の資料はみんなが使える。本体の README.md）: セッターは、レシーブ後のセット配分（パイプ・Zone2/1・クイック・Zone4）を、レシーブの評価（#・+・!）、ミドルのコール（A・B）、トスを上げた位置（OPTION AREA: ゾーン3、SHORT はゾーン2・9、LONG はゾーン4・7。+ レシーブからのクイックが 28% 以下なら OPTION ZONE の高さ（ネットからの奥行き）を半分にし、ゾーン3のネットから遠い半分〔サブゾーン A・D〕からのトスはどのエリアにも数えない。SHORT・LONG の枠は前後 2 つでコートの奥行きの半分〔1 つ 2.25m〕。左右の枠〔ゾーン2・9、4・7〕は、そこから自分の側のアタッカーへ上げたトスが反対側より多ければ SHORT〔赤〕、少なければ LONG〔青〕〔クイックとパイプは数えない。差が大きいほど濃い〕。OPTION ZONE はいつも灰色）ごとに（2 人で 1 ページ）。PDF と Excel に書き出せる | `setterSheet.ts`（画面からの入口）、`setterScout.ts`・`setterScoutHtml.ts`・`setterScoutXlsx.ts` |
| 分析「レセプション位置」と映像上の円: 映像からサーブの瞬間の受ける側を読み取り、レセプション3人（リベロと前衛・後衛のアウトサイド）の立ち位置と間隔をローテごとに出す。ポジションのない DVW では、アタックした位置・セットとレセプションの本数から推定する（`guessRoles.ts`。DVW と手で選んだポジションが優先）。リベロはシャツの色で見分け、分からないサーブはそのローテの定位置（左右）にいる人にする。Lが両アウトサイドより左になる組み合わせは選ばず、Lが一番右なら前衛のアウトサイドを一番左にし、隣との間隔が3.5mを超えたサーブは読み違いとして使わない。サーブの2秒前から0.2秒ごとの11コマをつないで、サーブの瞬間に隠れた選手も拾う。手前と奥それぞれで覚えた両チームのシャツとリベロの色で、相手の色の人は外す。同じローテで普段の位置から2m以上外れた人がいるサーブも使わない。普段の位置はフロートとそれ以外で別に持ち、フロートで前に出る分は外れとみなさない。リベロと後衛アウトサイドが1.5m未満に寄っているサーブは、入れ替わりの合図だが駆け引きで変わらないこともあるので、2人の円を点線にして「?」を付ける（`swapping`）。使えなかったサーブは、同じローテの他のサーブ（手前側が4本以上あれば手前側）の中央値から推定し、映像では点線の円にする。検出は別スレッド（4コア）で動かす。メインプロセスで動かすと映像の配信が止まり、再生がカクつく。後衛のオポジットは、ゾーン1の角にいる（向かう）ときと、レシーブの深さに4人並ぶときの右端を3人から外し、その陰で見えないレシーバーは定位置とみなす（図には数えない）。コートの確認が済んだ試合は、ブロック位置と同じ順番待ちで自動で読み取る（`useAutoRead.ts`）。ラリーだけの動画は、元の試合で読んだ結果を時刻をずらして引き継ぐ（`receptionCarry.ts`）。開いている試合のサーブ、次にアタック、その次にサーブの追尾（円を出して追う設定のときだけ。読み取り中は上部のメニューに進行バーと「中止」を出す（`ReadProgress.tsx`）。画面の「中止」を押すと、アプリを開き直すまで倉庫の順番読みは止まる。映像の円は手で直せる（丸と別の丸・人を押して入れ替え、丸のないサーブは3人を順に押す。このPCに保存し、同じローテで当てはまる他のサーブも同じ並びで読む。`useReceptionFixes.ts`）。床の印（塗り・輪・光・線で結んで間隔・なし）、頭の上の印、ラベル（背番号・名前・なし）は「表示」タブで選ぶ（`ReceptionMarkSettings.tsx`）。サーブの2秒前から2秒後まで映像のコートに3人の円も出し、選手の動きを追う。周りの全員も同時に追うので、前後を走り抜ける選手に円が移らない。レシーバーは立っていた位置から5m以上は動かず、2人が0.8m以内に重なることもないものとする。重なって1つの枠になり円が持っていかれた直後、元の位置にまだ人が立っていれば戻す（その1本を毎秒10コマで読み、`.tracks.json` に残す。書き出しには入らない）。モデル（YOLOX-S）と ONNX Runtime はインストーラーに入る（`scripts/fetch-detector.mjs` が `vendor/detector/` に用意し、`resources/detector/` に置く。Intel Mac は ONNX Runtime がないので出ない）。開発版はフォルダーから読む（`VR_BLOCK_DIR`、ふつうは `C:/video/blocker-spots`） | `receptionSpots.ts`・`guessRoles.ts`・`receptionDetect.ts`・`receptionJob.ts`・`useReceptionSpots.ts`・`ReceptionSpotsView.tsx`・`ReceptionSpotsMarks.tsx` |
| 新しいプロジェクトで対象チームに `HTH` が最初から入る | `App.tsx` |

許可されていないアカウントでも、プロジェクトにある T・D のスライドは表示・書き出しできる。
「構成を変える…」だけが出ない（`board.ts` の `canMake`）。

## 許可する人

次のどちらかのとき、機能が開く（`shared/account.ts` の `leaseState`、画面側は `renderer/src/account.ts` の `useInternal()`）。

- ログインのメールアドレスが、ビルドする PC の環境変数 `VR_INTERNAL_EMAILS`（カンマ区切り）にある
- サーバーが署名するリースの `apps` に `'editor-internal'`（`shared/edition.ts` の `INTERNAL_APP`）がある。
  サーバー側で許可したくなったとき用で、今はサーバーは入れていない

アドレスはメールのコードで確かめてあり、リースは署名付きなので、ふつうの操作ではなりすませない。

```
setx VR_INTERNAL_EMAILS "a@example.com,b@example.com"
```

- アプリに入るのは、小文字にしたアドレスの SHA-256 だけ（`electron.vite.config.ts`）。アドレスそのものは、
  リポジトリにもアプリにも入らない
- `npm run release` は `VR_INTERNAL_EMAILS` がないと止まる（入れ忘れると、誰にも開かなくなるため）
- 人を足す・外すときは、これを直して `npm run release`（新しい版が届けば変わる）
- Mac 版は Actions（`.github/workflows/mac.yml`）でビルドし、リポジトリの Secret `VR_INTERNAL_EMAILS` を使う。
  人を足す・外すときは、こちらも同じ値に直す（`gh secret set VR_INTERNAL_EMAILS --repo courtendvb/volley-reel`）

## 機能を足すとき

1. コードは `src/internal/` に置く
2. 本体から呼ぶ所は、`useInternal()` が true のときだけ出す
3. 文言（`t('…')` の日本語）は `src/internal/i18n-en.ts`・`i18n-es.ts` に入れる（`shared/i18n.ts` が足す）
4. サイトとマニュアル（`site/`）には書かない
