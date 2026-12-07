# bijoux — PBL最終レポート用 テスト結果

実行日 2026年12月7日（日本時間）。Windows x64、Node.js 24.18.0、npm 11.16.0、Next.js 16.5.0、Edge 158.0.4370.61（Playwright Core 1.65.2）。対象はコミット `eaa152f` と作業ツリーのLearn・クイズ等の変更。外部環境と実機での検証は別途必要。構成・ソースの説明は [PBL_REPORT_MATERIALS.md](PBL_REPORT_MATERIALS.md)。

## 1. 初回の実行結果（2026年12月7日、修正前）

| コマンド（`frontend` で実行） | 終了コード | 結果 |
| --- | ---: | --- |
| `npm.cmd run build` | 0 | 成功。Turbopackでコンパイル、TypeScript処理、静的生成37/37 |
| `npm.cmd run typecheck` | 0 | 成功。Next.jsルート型生成後に `tsc --noEmit` |
| `npm.cmd run lint` | 0 | 成功。ESLintの診断出力なし |
| `npm.cmd run test:pose` | 0 | 3/3件成功。角度、2D/3D、欠測・低信頼度、アスペクト比 |
| `npm.cmd run test:sync` | 0 | 5/5件成功。区間補正、時間マッピング、開始・終了検出、DTW等 |
| `npm.cmd run test:recommendations` | 0 | 5/5件成功。除外条件、優先順位、多様性、任意入力の影響等 |
| `npm.cmd run test:quality` | 0 | 360pxと1440pxで各29ページ・71内部URL。主要画面操作も成功 |
| `npm.cmd run test:sync-browser` | 0 | 390pxと1365px。実MP4 4.75秒/5.02秒、再生開始・停止・再開・区間終端・倍率・表示切替・ループ・復元を確認 |
| `npm.cmd run check:supabase` | 1 | URLと公開キーの読み込みは成功。接続チェックは未確認のまま終了 |
| 追加の辞書・クイズ操作（インラインPlaywright） | 0 | 360px・1440px。登録20件、検索・詳細・4本の実再生・全体クイズと用語別クイズ |
| Science配信APIのローカルスモーク | 0 | 一時SQLite・ワーカー停止で配信200、未認証編集403、未知パス404 |
| PWA・旧スポーツURL・認証エラー経路（インラインPlaywright） | 0 | localhostでmanifest、Service Worker、キャッシュ、オフライン案内とオンライン復帰。旧スポーツURLは404、認証コードなしはログインへリダイレクト |
| TODOの追加操作試験（インラインPlaywright） | 1 | `/todo` の見出しを確認できたが、追加ボタン有効化を待つ試行はタイムアウト。CRUDの成功は未確認 |

## 2. 実行条件とコマンド

最初にゲスト構成の本番ビルドを起動した。既存の `.env.local` を変更せず、次の2項目をプロセス環境で空白に上書きした。アプリの設定判定はトリム等を行うため、ブラウザー回帰テストでは外部のアカウント処理を使わない。接続チェックだけはこの上書きのない別シェルで実行した。
今回のビルドとテストは導入済みの依存を使用した。新規クローンからの `npm ci` は今回実行していない。

```powershell
Set-Location frontend
$env:NEXT_PUBLIC_SUPABASE_URL = ' '
$env:NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = ' '
npm.cmd run build
npm.cmd run typecheck
npm.cmd run start -- --hostname 127.0.0.1 --port 3228
```

起動中に別ターミナルから実行（`BIJOUX_CHROME_PATH` は手元のChromium系実行ファイルに合わせる）。

```powershell
Set-Location frontend
npm.cmd run lint
npm.cmd run test:pose
npm.cmd run test:sync
npm.cmd run test:recommendations
$env:BIJOUX_TEST_URL = 'http://127.0.0.1:3228'
$env:BIJOUX_CHROME_PATH = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
npm.cmd run test:quality
npm.cmd run test:sync-browser
# Supabase URL・キーの上書きがない別シェルの frontend で実行
npm.cmd run check:supabase
```

Scienceはルートで一時SQLiteを指定し、公開APIだけを起動した。本番のDB、PubMed、OpenAI APIは使用していない。

```powershell
$env:SCIENCE_DB_PATH = Join-Path $env:TEMP ("bijoux-pbl-" + [guid]::NewGuid().ToString() + ".sqlite")
$env:SCIENCE_RUN_WORKER = '0'
$env:SCIENCE_PORT = '3229'
node backend/science/index.mjs serve
# 別ターミナルから127.0.0.1:3229の3経路にGET
```

辞書・クイズの追加試験は、インラインPlaywrightから `/` のLearnリンクを開き、`legacy-data.json` と表示名・本文を照合した。仏語アクセント無し、日本語名・意味、該当無しで検索し、使用場面開閉後に各動画の `play()` と `timeupdate` を確認した。3問を1問誤答・2問正答で進めて `2 / 3 問正解` と再挑戦を確認し、プリエの用語別クイズを正答した。localhost:8000への通信とページ例外がなかったことを確認した。

PWAの追加試験では `/manifest.webmanifest` の `standalone` と2種類のアイコンを確認した。通常ページからの自動登録待ちはチャンク読み込み例外の出た試行でタイムアウトしたので、`/offline.html` を開いて `navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" })` を明示実行した。制御開始後にキャッシュキーを照合し、Playwrightの `context.setOffline(true)` でオフライン案内に遷移、オンライン復帰後にScienceを開いた。この追加試験で自動登録の成功までは確認していない。

TODOは `/todo` を直接開き、入力 → 追加 → 完了 → 再読み込み → 削除を試す手順とした。追加ボタンの有効化待ちで停止。追加診断中にNext.jsの静的JavaScriptチャンクがHTTP 500になったが、初回の停止が同じ原因かは確認できなかった。HTTP応答と見出しを検証する全体回帰テストは成功している。

## 3. コンソール出力の抜粋

時刻やルート一覧、PowerShellのラッパーが追加したスタックは省略。終了コードは各コマンド実行後に記録した。キー、接続先の実URL、アカウント情報は記録していない。

角度・同期テストでは `MODULE_TYPELESS_PACKAGE_JSON` の警告が出たが、アサーションは全件通過した。

```text
> bijyou-frontend@0.1.0 build
> next build
▲ Next.js 16.5.0 (Turbopack)
✓ Compiled successfully in 7.5s
  Finished TypeScript in 27.0s ...
✓ Generating static pages using 7 workers (37/37) in 2.5s
Exit code: 0

> bijyou-frontend@0.1.0 typecheck
> next typegen && tsc --noEmit
Generating route types...
✓ Types generated successfully
Exit code: 0

> bijyou-frontend@0.1.0 lint
> eslint .
Exit code: 0

> bijyou-frontend@0.1.0 test:pose
> node --test app/compare/pose-math.test.mjs
ℹ tests 3
ℹ pass 3
ℹ fail 0
Exit code: 0

> bijyou-frontend@0.1.0 test:sync
> node --test app/compare/sync-math.test.mjs
ℹ tests 5
ℹ pass 5
ℹ fail 0
Exit code: 0

> bijyou-frontend@0.1.0 test:recommendations
> node --test app/pause/rank-recommendations.test.mjs
ℹ tests 5
ℹ pass 5
ℹ fail 0
Exit code: 0

> bijyou-frontend@0.1.0 test:quality
> node scripts/test-quality.mjs
360px: 29 pages, 71 internal URLs, onboarding, dictionary, video comparison, timer and local records passed
1440px: 29 pages, 71 internal URLs, onboarding, dictionary, video comparison, timer and local records passed
Exit code: 0

> bijyou-frontend@0.1.0 test:sync-browser
> node scripts/test-practice-sync.mjs
390px: real videos 4.75s vs 5.02s; non-zero seek before play, pause and resume, start/end, 0.8× rate, both layouts, loop and restore passed
1365px: real videos 4.75s vs 5.02s; non-zero seek before play, pause and resume, start/end, 0.8× rate, both layouts, loop and restore passed
Exit code: 0

> bijyou-frontend@0.1.0 check:supabase
> node scripts/check-supabase.mjs
Supabase URL: loaded
Supabase publishable key: loaded
Supabase connection could not be verified.
Exit code: 1

360px: dictionary, four playing videos, general and term quizzes passed
1440px: dictionary, four playing videos, general and term quizzes passed
Exit code: 0

Science API port 3229
GET /science/articles: HTTP 200, JSON array (0 articles)
GET /science/admin without token: HTTP 403
GET /unknown: HTTP 404
Exit code: 0

/sports: 404; /auth/callback without code: 307 and auth_error=1
PWA: manifest, service worker, cache allowlist, offline fallback and reconnect passed
Exit code: 0

locator.click: Timeout 12000ms exceeded.
- waiting for getByRole('button', { name: '追加', exact: true })
- element is not enabled
Exit code: 1

Chunk HTTP 500 /_next/static/chunks/0-3sryt_mrogn.js
Page exception: Failed to load chunk /_next/static/chunks/0-3sryt_mrogn.js from module 54026
```

## 4. ページと操作の確認範囲

| 画面・経路 | 確認内容 |
| --- | --- |
| `/` | 本文へのスキップリンク、初回ガイド、利用目的変更、目的による表示順とPauseへのリンク、週次目標の保持 |
| `/learn`, `/quiz`, `/quiz?term=plie` | 20件表示、4本の動画実再生、検索0件、使用場面と詳細、お気に入りと絞り込み操作、クイズの正誤・得点・再挑戦 |
| `/compare` | 動画ファイル選択、手動の位置調整、非ゼロ開始、左右反転・透明度、再生倍率、重ね/横並び、トリム復元、手動・通常・等時間モード |
| `/logs`, `/growth/calendar` | 用語挿入、日記登録、カレンダーへの反映。編集・削除は今回の回帰テスト対象外 |
| `/pause` | ブラウザーの時計を制御して予定の開始・15分延期・停止。運動の開始・中止・保存 |
| `/science`, `/science/bookmarks`, 同梱記事ID4件 | ページの表示、見出し、内部URL。存在しない記事IDに404。遠隔配信の連携・保存操作は未確認 |
| `/admin`, `/admin/export?kind=usage` | ゲスト時のアクセス拒否。管理者としての閲覧・編集・CSV出力は未確認 |
| `/growth`, `/growth/practice`, `/growth/pause`, `/profile` | ページ応答・見出し・横方向のはみ出しを確認 |
| `/todo` | ページ応答・見出し・横方向のはみ出しを確認。追加操作試験でタイムアウトし、追加・完了・削除は未確認 |
| `/feedback`, `/forgot-password`, `/login`, `/privacy`, `/reset-password`, `/settings`, `/settings/notifications`, `/settings/privacy`, `/signup`, `/terms` | ページ応答・見出し・横方向のはみ出しを確認。外部認証・送信・通知登録は別の検証が必要 |

29ページの数え方は、リポジトリの固定 `page.tsx` と同梱Science記事4件で、ゲスト403を期待する管理画面を含む。横幅チェックは管理画面を除く。71内部URLはテストが検出して確認した同一オリジンのパスとクエリ。静的生成37件はビルド側の集計で、両者の件数は異なる指標。

### 同期テストの解釈

実ファイルは `backend/static/videos/Plie_Ex.mp4` と `ronde_Ex.mp4`。区間は例として0.50–3.50秒と0.75–3.15秒。等時間同期でモデル1.00倍を基準に自分の動画が0.80倍、自分基準ではモデル1.25倍・自分1.00倍になった。テストは通常0.06秒の位置許容差、速度の一部は0.001の許容差でアサートする。これは2本・2表示幅での合格基準で、平均同期誤差やAI同期の実映像精度ではない。

## 5. 未確認項目と切り分け

- **Supabaseの接続・マイグレーション** — スクリプトはURL・公開キーの読み込みを表示したがHTTPステータスを得ていない。アクセス制限、到達性、接続先サービスの状態等のどれが原因かは未確定。SQL 001–004、実アカウントのRLS、Storage・アカウント削除は検証用DBで別途確認する。提供されたスクリプトの結果だけで、DBにテーブルが存在しないとは判断しない。
- **実Google OAuth・メール** — ライブの許可画面、コード交換成功、メール受信、再設定の往復は未確認。プロバイダーを設定した検証環境で確認する。
- **Web PushとPWA実機** — HTTPSの定期処理、ブラウザー終了時のOS受信、Android/iPhoneへのインストールは今回未実施。手動登録によるブラウザー検証の範囲は上記の通り。
- **MediaPipeと同期精度** — 角度計算と時系列アルゴリズムの単体検証、手動・等時間の実MP4再生は確認済み。外部モデルを用いた実推論、AI開始・DTWの映像精度、多様な環境・姿勢での性能は未確認。
- **Scienceの外部運用、旧FastAPI、Lighthouse、本番公開** — PubMed/AI下書き、編集者による公開、Pythonの旧サーバーとPostgreSQL、Lighthouseスコア、本番Vercelの挙動は今回未実施。READMEの過去の実績と混ぜない。

## 6. 最終提出前の追加検証（2026年12月7日）

### TODO・チャンク・PWAの切り分け

| 項目 | 修正・検証前 | 修正・検証後 |
| --- | --- | --- |
| TODO | 初回記録は追加ボタンが有効にならずタイムアウト。編集前のビルドを新しい `next start` で起動し直した場合は、入力後に追加ボタンが有効になった | 入力とボタンをフォーム送信に統一し、初期読込中は入力を無効にして操作開始を明示。チェックボックスのラベルをクリックで操作可能にした。360pxと1440pxで追加、完了・未完了の切替、再読み込み後の完了保持、確認ダイアログからの削除と削除後の再読み込みを確認 |
| 静的JS | 旧プロセス（3233）を起動した状態で同じ `.next` に再ビルドしたところ、`/todo` のHTMLはHTTP 200だが、参照した13本中2本がHTTP 500になった。初回に記録したチャンク名は今回404。初回と同一の起動履歴までは確定できない | ビルド完了後に別の新しい `next start`（3234）を起動すると、`/todo` は13/13本、`/learn` は10/10本のHTML参照JSがHTTP 200。回帰テストでも静的アセットのHTTPエラーは0件。再ビルド前に旧サーバーを停止し、完了後に起動する |
| PWA | 初回の自動登録試験はチャンク読み込みエラー後にタイムアウトし、手動登録だけで確認した。編集前ビルドの起動し直しではブラウザーが通常ページを制御した | 既存の自動登録実装を維持。キャッシュのないブラウザーでホームを開くだけで `/sw.js` の制御を待ち、オフラインでLearnへ遷移して案内を表示、その後オンラインに復帰。360pxと1440pxで成功 |

HTMLが返るだけでは、クライアントJSで動くTODOとService Worker登録が起動したことを確認できない。起動中のサーバーが別ビルドの成果物にアクセスすると同型の障害が再現したため、修正後の確認ではビルドと配信を分離した。元のタイムアウトをTODOの保存処理の異常と断定する証拠は得られていない。

### 最終再実行のコマンドと出力

ゲスト構成のPowerShellで実行。依存は導入済みのものを使用し、外部接続診断だけはゲスト用の環境上書きがない別シェルで実行した。

```powershell
Set-Location frontend
$env:NEXT_PUBLIC_SUPABASE_URL = ' '
$env:NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = ' '
npm.cmd run typecheck
npm.cmd run build
npm.cmd run lint
npm.cmd run test:pose
npm.cmd run test:sync
npm.cmd run test:recommendations
# ビルド済み成果物を新規プロセスで配信
npm.cmd run start -- --hostname 127.0.0.1 --port 3234
```

```powershell
# 別ターミナルの frontend
$env:BIJOUX_TEST_URL = 'http://127.0.0.1:3234'
$env:BIJOUX_CHROME_PATH = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
npm.cmd run test:quality
npm.cmd run test:sync-browser
# 上記のSupabase上書きがないシェルで実行
npm.cmd run check:supabase
```

| 実行対象 | 終了コード | 実際の結果 |
| --- | ---: | --- |
| `typecheck` | 0 | ルート型生成・`tsc --noEmit` 成功 |
| `build` | 0 | コンパイル成功、静的生成37/37 |
| `lint` | 0 | ESLintの診断なし |
| `test:pose` | 0 | 3/3成功 |
| `test:sync` | 0 | 5/5成功 |
| `test:recommendations` | 0 | 5/5成功 |
| `test:quality` | 0 | 360px・1440pxで各29ページ、71内部URL、TODOとPWAを含む操作が成功 |
| `test:sync-browser` | 0 | 390px・1365pxで付属の実MP4の同期、区間、速度、ループと復元が成功 |
| `check:supabase` | 1 | Auth HTTP 200、Data APIの4件はHTTP 404。下記に出力を記録 |
| `supabase/tests/account_rls.sql` | 未実行 | 外部DBへの書き込みが伴うため未実行。今回の環境で起動できる隔離用PostgreSQL/Supabaseを確認できなかった |

```text
✓ Types generated successfully
✓ Compiled successfully in 6.5s
✓ Generating static pages using 7 workers (37/37) in 2.4s
/todo document 200 current JS chunks HTTP 200 13/13
/learn document 200 current JS chunks HTTP 200 10/10
360px: 29 pages, 71 internal URLs, onboarding, dictionary, video comparison, timer, local records, TODO CRUD, automatic Service Worker and offline fallback passed
1440px: 29 pages, 71 internal URLs, onboarding, dictionary, video comparison, timer, local records, TODO CRUD, automatic Service Worker and offline fallback passed
390px: real videos 4.75s vs 5.02s; non-zero seek before play, pause and resume, start/end, 0.8× rate, both layouts, loop and restore passed
1365px: real videos 4.75s vs 5.02s; non-zero seek before play, pause and resume, start/end, 0.8× rate, both layouts, loop and restore passed
```

今回変更したファイルは [TODO画面](../frontend/app/todo/page.tsx)、[ブラウザー回帰テスト](../frontend/scripts/test-quality.mjs)、[Supabase診断](../frontend/scripts/check-supabase.mjs)、[ルートREADME](../README.md)、[Supabase設定README](../supabase/README.md)、[Git除外設定](../.gitignore)、このテスト結果。PWAのService Worker、OAuthコールバック、SQLマイグレーションのソースは変更不要と判断した。実機インストールとPush配信、Google実アカウントによるOAuthは今回の合格範囲外。

### Supabaseの診断と管理画面での確認

同じ `npm.cmd run check:supabase` を段階別に診断するように更新した。設定の構文・公開キー形式、DNS、接続エラー、HTTPステータス、認証プロバイダー、各スキーマの目印を出力する。実URL、キー、応答本文は出力しない。DBに送るのは公開キーによる `GET` と `limit=0` の照会。発行済みの公開キーがどのプロジェクトに対応するかはHTTP応答でも検証する。

制限された環境ではDNS解決後の接続が拒否された。外部通信を許可したシェルで、同じ設定を用いて読み取り専用で再実行した結果は以下。Authは稼働し、URL・公開キーの組み合わせで応答を取得できた。Data APIの404は、対象テーブルがそのAPIのスキーマキャッシュで見つからなかったことを示す。SQLの適用履歴やDB上の存在は、権限のあるDashboardから別に確認する。

```text
> npm.cmd run check:supabase
Supabase URL: loaded
Supabase publishable key: public format recognized
App Google login: disabled
DNS: resolved
Auth endpoint: HTTP 200
Email provider: enabled
Google provider: disabled
Email registration: allowed
Email confirmation: email link required
Data API 202612030001 (profiles): HTTP 404 — missing from API schema
Data API 202612030002 (recommendations): HTTP 404 — missing from API schema
Data API 202612030003 (notification_settings): HTTP 404 — missing from API schema
Data API 202612030004 (pose_catalog): HTTP 404 — missing from API schema
Exit code: 1
```

1. Supabase Dashboardで対象プロジェクトを開き、Project URLと公開キーが `frontend/.env.local` の参照先と同一プロジェクトであることを確認する。AuthがHTTP 200を返したため、現設定で公開キーを取り替える根拠はない。Mainと開発ブランチを併用している場合は接続先のブランチも確認する。
2. SQL Editorで次の読み取り専用クエリを実行すると、テーブルの有無を切り分けられる。CLI経由の適用履歴がある場合はDashboardの履歴または `supabase_migrations.schema_migrations` を照合する。SQL Editorで過去に直接実行したSQLはCLIの履歴に現れない場合がある。

   ```sql
   select to_regclass('public.profiles') as accounts,
          to_regclass('public.recommendations') as recommendations,
          to_regclass('public.notification_settings') as notifications,
          to_regclass('public.pose_catalog') as operations;
   ```

3. 対象テーブルがなければ、検証プロジェクトのバックアップ・既存定義・履歴を確認し、権限のある担当者が [migrations](../supabase/migrations/) の `202612030001` から `202612030004` を番号順に適用する。部分適用済みの場合はファイルを盲目的に再実行せず、欠けている定義を照合する。テーブルが存在する場合は、DashboardのData APIのExposed schemasに `public` があるか、対象の接続先とスキーマキャッシュが一致しているかを確認する。
4. `npm.cmd run check:supabase` を再実行する。001〜003は公開キーで拒否され、004の公開ポーズカタログだけが読み取り可能な状態を期待する。個人テーブルの公開権限は付与しない。メールの到達とアカウント間のRLSは別試験とする。

### OAuth 2.0の設定と受入確認

現行の `AuthForm.tsx` がGoogle認証を開始し、`auth/callback/route.ts` がPKCEコードを交換して `/profile` に遷移する。ログアウトは `/settings` の「この端末でログアウト」。今回、アプリ側フラグとSupabase側Googleプロバイダーはいずれも無効だった。Google CloudとSupabaseの設定は担当者による操作が必要。

1. Supabase Dashboardの **Authentication → Sign In / Providers → Google** から、表示されているSupabaseのコールバックURLを控える。通常は `https://<project-ref>.supabase.co/auth/v1/callback`。
2. Google Cloudの **Google Auth Platform → Branding / Audience** でアプリ名と連絡先を設定する。公開ステータスがTestingなら発表で使うGoogleアカウントをTest usersへ追加する。 **Clients** でWeb applicationのOAuthクライアントを作成し、Authorized JavaScript originsへ `http://localhost:3000` と実際の公開オリジンを、Authorized redirect URIsへ手順1のSupabase URLを登録する。
3. SupabaseのGoogleプロバイダーにクライアントIDとシークレットを入力して有効化する。 **Authentication → URL Configuration** でSite URLを所定のアプリURLにし、Redirect URLsに `http://localhost:3000/auth/callback` と公開アプリの `/auth/callback` を入れる。メール再設定を使うなら `?flow=recovery` 付きも登録する。ポートやホスト名が異なる場合は実際に開くオリジンに合わせる。
4. `frontend/.env.local` で `NEXT_PUBLIC_BIJOUX_GOOGLE_ENABLED=1` にし、開発サーバーを再起動する。本番ビルドで試すときは再ビルドする。GoogleのシークレットはSupabase Dashboardに保存する。
5. 新規ブラウザープロファイルで `http://localhost:3000/login` を開き **Googleで続ける** を押す。Googleのアカウント選択・同意画面を確認し、同意後の `/profile` と再読み込み後のログイン状態を確認する。次に `/settings` で **この端末でログアウト** を押し、ホームへ戻り、再読み込み後も未ログインであることを確認する。発表用の画像には認可コード、Cookie、ユーザーのメールアドレスを載せない。

設定用資料は [SupabaseのGoogleログイン](https://supabase.com/docs/guides/auth/social-sign-in/auth-google)、[許可リダイレクトURL](https://supabase.com/docs/guides/auth/redirect-urls)。今回の実テストではGoogle画面・ログイン成功・実セッションのログアウトに到達していない。

### GitHub・Vercelの公開準備

- GitHubに含めるのはレビュー済みのソース、`package-lock.json`、公開可能な `.env.example`、SQL定義、テスト、PBL資料、辞書データと配信許諾のある動画。 `git status --short`、`git diff`、ステージ後の `git diff --cached --name-only` で意図したファイルに限る。既存の旧版由来の変更、Next.jsが生成した `next-env.d.ts` の差分と `AGENTS.md`、既に追跡されている `Zone.Identifier` 付き項目は提出用差分と区別して確認する。
- `frontend/.env.local`、誤表記の `frontend/. env.local`、`backend/.env`、`backend/.env.science`、node_modules、.next、out、TypeScriptの増分キャッシュは除外対象。Googleクライアントシークレット、Supabase service role、Push秘密鍵、Cronトークン、Science管理シークレットはリポジトリや報告書に載せない。
- VercelはRoot Directoryを `frontend`、Node.jsを24.xにする。Googleログインを提供する環境は `NEXT_PUBLIC_SUPABASE_URL`、`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`、`NEXT_PUBLIC_BIJOUX_GOOGLE_ENABLED=1` を設定し、対象環境を再ビルドする。アカウント削除と通知のサーバー処理で `SUPABASE_SERVICE_ROLE_KEY` を使用。通知を提供する場合は `WEB_PUSH_PUBLIC_KEY`、`WEB_PUSH_PRIVATE_KEY`、`WEB_PUSH_SUBJECT`、`WEB_PUSH_CRON_SECRET`、外部Science配信・管理を使う場合は `SCIENCE_API_URL`、`SCIENCE_ADMIN_SECRET` をサーバー設定に追加する。辞書・クイズは同梱のため専用APIの変数は不要。 [Vercel環境変数](https://vercel.com/docs/environment-variables)

この調査中にGitHubへのpush、Vercelのデプロイ、外部DBのSQL適用や編集は行っていない。
