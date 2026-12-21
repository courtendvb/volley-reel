# AGENTS.md — このリポジトリで作業する AI エージェントへ

このリポジトリは Claude Code と Codex の両方が作業する。どちらもこのファイルに従う。
（Claude Code は `CLAUDE.md` 経由でこのファイルを読む。）
アプリの中身は [README.md](README.md)、設計は [docs/design.md](docs/design.md)、
チーム専用の機能は [src/internal/README.md](src/internal/README.md) を読むこと。

## 1. 譲れないこと

破ると利用者（モニター）やリリースに実害が出るもの。迷ったら止まってユーザーに聞く。

### リリースと自動更新
- 公開リポジトリ `courtendvb/syncscout-video-editor-releases` が、インストール済みのアプリの更新元。
  旧名 `volley-reel-releases` で**リポジトリを作り直してはいけない**（GitHub のリダイレクトが切れ、古いアプリが更新できなくなる）。
- **アップデーターを「インストールまで進む」形で試さない**。`VR_UPDATE_TEST` は見つけてダウンロードするだけ。
  サンドボックスのシェルから起動したインストールが、この PC のアプリを置き換えて見えない状態で残したことがある。
- リリースはユーザーが「リリースして」と言ったときだけ行う（手順は下の「リリースの手順」）。勝手に `npm run release` しない。
- リリースのビルドで `node_modules` をジャンクション（シンボリックリンク）にしない。
  electron-builder が依存を辿れず、起動しないアプリが出荷された（1.0.7）。`scripts/asar-deps.mjs` が止めるが、回避しないこと。
- `vendor/packs/` に選手写真パックがあると `npm run release` は止まる。止まったら外す。`VR_RELEASE_WITH_PACKS=1` で回避しない。

### 秘密と個人データ
- `VR_INTERNAL_EMAILS`（チーム専用機能を開くアカウント）の値を**表示・ログ出力・コミットしない**。
  Windows のユーザー環境変数にある。PowerShell で読むときは
  `$env:VR_INTERNAL_EMAILS = [Environment]::GetEnvironmentVariable('VR_INTERNAL_EMAILS','User')`。
  メールアドレスを手で打たない（ログイン用は別名アドレスで、打つと機能が出ない）。
- 試合の動画・スカウトファイル（`.mp4` `.mts` `.dvw` `.vsm`）はコミットしない（`.gitignore` 済み。大きく、個人データ）。
- `vendor/`（ffmpeg、検出モデル）はコミットしない。
- このリポジトリは公開。知られて困る情報をコード・コメント・PR に書かない。
- インストール版は起動時に `VR_*` 環境変数をすべて捨てる（`src/main/devEnv.ts`）。これを緩めない。

### 他の作業を壊さない
- `git worktree list` に多数の worktree がある（`.claude/worktrees/*`、`../volley-reel-*`）。
  **自分が作っていない worktree・ブランチ・未コミットの変更に触らない**（編集・削除・`reset`・`checkout --`・`stash` しない）。
- 追跡されていないファイル（例: `scripts/blocker-spots.mjs`、`scripts/reception-spots.mjs`、`scripts/serve-onset.mjs`、`promo-reports/`）はユーザーの実験物。消さない、勝手にコミットしない。
- `C:\video\` 以下はユーザーの素材と正解データ（`blocker-truth` など）。読むのはよいが、書き換え・削除しない。
- `main` へ直接 push しない。force push しない。PR を自分の判断でマージしない（マージはユーザーの指示か「リリースして」のときだけ）。

## 2. 作業の進め方

- 1 つの作業 = 1 つのブランチ（`feat/…` `fix/…` `docs/…` `site/…` `release/<ver>`）。
  メインのチェックアウトに他人の未コミット作業があるなら、`git worktree add` で別フォルダを作って作業する。
- worktree には `vendor/` がない。開発版を動かすときは `FFMPEG_DIR` をメインのチェックアウトの `vendor/ffmpeg/bin` に向ける。
- 完了の条件: `npm run typecheck` と `npm test` が通る（CI も typecheck・test・build を Windows で回す）。
  ロジックを変えたらテスト（`*.test.ts`、vitest）を足す。
- 開発版の起動（チーム専用機能も確かめるとき）:
  ```powershell
  $env:VR_INTERNAL_EMAILS = [Environment]::GetEnvironmentVariable('VR_INTERNAL_EMAILS','User'); npm.cmd run dev
  ```
  PowerShell では実行ポリシーで `npm.ps1` が止まるので `npm.cmd` を使う。
- 依存を足すのは最小限に。バージョンは `package.json` で固定（`^` を付けない）。

## 3. 言葉と書き方

- **ユーザーへの返答は日本語**。
- **コミットメッセージ・PR のタイトルと本文・コードのコメントは英語**。
  コミットは「何がどう変わったか」を命令形の 1 行で（例: `Keep recent projects from vanishing from the home list`）。
  PR 本文は短く、利用者から見た変化を書く。
- README・docs・`src/internal/README.md` は日本語。機能を足したり挙動を変えたら、該当する README の説明も直す。
- UI の文字列は**日本語でコードに書き**、英語・スペイン語は `src/shared/i18n-en.ts` / `i18n-es.ts`
  （チーム専用は `src/internal/i18n-*.ts`）に足す。足し忘れると英語版に日本語が出るので、新しい文字列には必ず訳を付ける。
- 用語（ユーザーが決めたもの）:
  - セッターの配分は「**セット配分**」／"Set distribution"。「トス配分」とは書かない。
  - 許可したアカウントだけに出る機能は「**チーム専用**」（英語のコメントでは "the team's own features"）。「身内版」「internal」と呼ばない。
  - 利用者・テスターは「モニター」。

## 4. UI の方針

- **選べることを増やさない**。新しい部品は何も触らなくても動き、表に出す選択肢は 1 つまで、残りは「詳しい設定」にたたむ。
  要望で選択肢が増えそうなときは、既存のものに組み込むか置き換える。
- 1 つのカードや部品の表示設定は、その部品を編集する場所に置く（動画全体の設定ダイアログに置かない）。
  アプリが自動で入れる数値は手で書き換えられるようにする。タイトルカードの数値の既定はプロジェクト全体。
- 書体は今のまま（Segoe UI / Yu Gothic UI、Mac は Hiragino）。読みやすさのための書体変更は提案しない（BIZ UDPゴシックは試して不採用）。
  サイズ・太さ・間隔・等幅数字で解決する。
- チーム専用の機能は、許可されていないアカウントには存在も見せない。新しいチーム専用機能は `src/internal/` に置き、`src/internal/README.md` の表に足す。

## 5. ユーザーが決めたこと（蒸し返さない）

- 演出: 「オート・ズーム」と「セットの軌道」は出荷済み。**残像・選手のストロボ・セット軌道のボールの輪は外した**。頼まれない限り戻さない。
  サーブの軌道は入れない（狙いと実際が合わない）。シルエットは作らない。
- レセプション位置の印は画面だけ。書き出しには入れない（未対応ではなく意図）。
- 全選手の全プレー追跡は「いつか」。ユーザーが言い出すまで始めない・提案しない。
- 検出モデルは YOLOX-s（fp16 を優先、`VR_MODEL_FULL=1` で fp32）。yolox_tiny は精度が落ちて不採用。
  姿勢推定など、ずっと重いモデルは望まれていない。
- 映像解析の精度を上げるときは、手作業を増やさず、バレーボールのルール（ユーザーに確認できるもの）で絞る。
  スカウトの時刻は人のキー入力なので 1 秒ほどずれる。瞬間は映像から取る。
- 有料化: アカウントとライセンスは SyncScout 全体で 1 つ（`src/shared/account.ts` の `gate`、`src/main/account.ts`）。
  制限や料金の扱いを変えるときは、実装前にユーザーに確認する。

## 6. リリースの手順（「リリースして」と言われたときだけ）

1. CI が通っている開いた PR をマージする（`gh pr merge --merge`。自動マージは使えない）。衝突が製品の判断を要するときは止まって聞く。
2. `release/<ver>` ブランチで `package.json` と `package-lock.json` の `version` を上げ（既定はパッチ）、PR にしてマージする。
3. 更新した `main` で `node scripts/release.mjs`（`VR_INTERNAL_EMAILS` を上の方法で読み込んでから）。
   作業中の未コミットがあるチェックアウトではビルドしない（作業ツリーがそのまま入る）。
   一時 worktree を `origin/main` で作り、`npm ci` し（`node_modules` はジャンクションにしない）、`vendor` だけジャンクションし、
   終わったら `vendor` のジャンクションを外してから `git worktree remove` する。
4. Mac ビルドはマイナー以上（x.y.0）のときだけ（Actions の「Mac build」）。パッチは Windows のみ。
   公開済みのリリースに Mac のファイルを足すときは、zip・dmg を先に、`latest-mac.yml` を最後に、1 つずつ上げる。
5. リリースリポジトリの `v<ver>` が下書きでなく、`latest.yml`・インストーラー・blockmap があり、インストーラーの sha256 が `release/` と一致するのを確かめて報告する。

## 7. Claude Code と Codex の分担

- 同じファイルを 2 つのエージェントが同時に編集しない。自分の作業は自分のブランチ・worktree の中だけで行う。
- 相手が作ったブランチや PR に手を入れるのは、ユーザーに頼まれたときだけ。
- レビューを頼まれたら、指摘はコメント（PR コメントか返答）で返し、相手のブランチに勝手にコミットしない。
- 決まったことや学んだことで、両方が知るべきもの（新しい用語、譲れないルール、不採用にした案）は、このファイルに追記する PR を出す。
