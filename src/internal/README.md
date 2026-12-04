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
| ポッシビリティー（Poss）のすべて: マッチレポートのサーブ欄「Poss」（画面と PDF）、プレー一覧の **P**、チーム比較の「POSS%」「POSSIBILITY/SET」 | `shared/reportHtml.ts` の `poss`、`MatchReportDialog.tsx`、`PlayList.tsx`、`shared/compare.ts` の `internal`（`rowsFor`） |
| マッチレポートのサーブ欄「Idx」（サーブインデックス。Poss の右、BP% の左。画面と PDF） | `shared/reportHtml.ts` の `poss`、`MatchReportDialog.tsx` |
| 分析「サーブの効果」の「Idx」（サーブインデックス） | `AnalysisDialog.tsx` の `Serves` |
| データスライド「ローテーション」の左下の **CALL A**（KA と KC）と **CALL B**（KB と KQ）: # + ! レセプションのあとの配分。セッターがこれらのコールを使っているときだけ | `shared/rotationBoard.ts` の `CALL_GROUPS`・`callGroupTable` |
| 「資料作成」（上のバーのボタン）: 選んだチームのサーブとアタックの資料を A4 縦で（PDF と Excel に書き出せる）。サーブは選手ごとのコースの図・Eff.・S=・Ace・種類と狙い（4 人 × 3 段、残りは 2 ページ目）。アタックは選手 1 人で 1 段（MB は 2 人で 1 段）、OH は Zone4（ハイボール以外を、相手のライト側のブロックが OP のとき・S のときで 2 つ）、Zone4 ハイボール、パイプ、OP は Zone2・Zone1、MB は打数の多い 2 つの攻撃。OH・OP はオプションで「パス別」にでき、その場合は Zone4（OP は Zone2 と、2 段目に Zone1）をレセプション #+・レセプション !・トランジション（どれもハイボール以外）・ハイボール（レセプションとトランジションの両方）の 4 つに分ける。アタックのコーンは、コースが集まるところごとに 1 つずつ。セッターは、レシーブ後のセット配分（パイプ・Zone2/1・クイック・Zone4）を、レシーブの評価（#・+・!）、ミドルのコール（A・B）、トスを上げた位置（OPTION AREA: ゾーン3、SHORT はゾーン2・9、LONG はゾーン4・7。+ レシーブからのクイックが 28% 以下なら OPTION ZONE の高さ（ネットからの奥行き）を半分にし、ゾーン3のネットから遠い半分〔サブゾーン A・D〕からのトスはどのエリアにも数えない。SHORT・LONG の枠は前後 2 つでコートの奥行きの半分〔1 つ 2.25m〕。左右の枠〔ゾーン2・9、4・7〕は、そこから自分の側のアタッカーへ上げたトスが反対側より多ければ SHORT〔赤〕、少なければ LONG〔青〕〔クイックとパイプは数えない。差が大きいほど濃い〕。OPTION ZONE はいつも灰色）ごとに（2 人で 1 ページ）。チームは分析対象チーム、次に試合数の多い順 | `serveScout.ts`・`serveScoutHtml.ts`・`serveScoutXlsx.ts`、`attackScout.ts`・`attackScoutHtml.ts`・`attackScoutXlsx.ts`、`setterScout.ts`・`setterScoutHtml.ts`・`setterScoutXlsx.ts`、`xlsx.ts`、`ServeScoutDialog.tsx`。オプションでヒートマップ、線・点・コーンの形を選べる |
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
