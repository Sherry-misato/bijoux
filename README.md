# bijoux 1.1

バレエの練習、作業中の休憩、科学記事の読書を一つの場所で記録するWebアプリです。

| 機能 | 入口 |
| --- | --- |
| ホーム、パ辞書、クイズ、日記、課題 | `/`、`/learn`、`/quiz`、`/logs`、`/todo` |
| 動画比較、MediaPipeの骨格分析 | `/compare` |
| 休憩タイマー、個別推薦 | `/pause` |
| Science & Wellness、保存論文 | `/science`、`/science/[id]`、`/science/bookmarks` |
| 成長記録、カレンダー | `/profile`、`/growth`、`/growth/practice`、`/growth/pause`、`/growth/calendar` |
| 認証、アカウント、通知 | `/login`、`/signup`、`/forgot-password`、`/reset-password`、`/settings`、`/settings/privacy`、`/settings/notifications` |
| プライバシー、利用条件 | `/privacy`、`/terms` |
| フィードバック、運営管理 | `/feedback`、`/admin` |

## ローカル起動

Node.js 24 と、既存のFastAPIを利用する場合はPython 3.11以上・PostgreSQLが必要です。

1. パ辞書・クイズを使う場合は、ルートで `docker compose up -d` を実行し、`backend/.env.example` を `backend/.env` にコピーします。次に `backend` で `python -m venv .venv` を実行し、仮想環境で `pip install -r requirements.txt` と `uvicorn main:app --host 127.0.0.1 --port 8000` を実行します。APIは起動時にパ辞書とクイズの初期データを準備します。
2. `frontend/.env.example` を `frontend/.env.local` にコピーします。Supabaseを使用する場合は公開用のURLとキーを設定します。ゲストの記録はブラウザー内に保存され、アカウントのクラウド同期や健康記録・動画の送信は利用者が選択します。
3. `frontend` で `npm ci` と `npm run dev` を実行し、`http://localhost:3000` を開きます。

```sh
cd frontend
npm run lint
npm run typecheck
npm run test:pose
npm run test:sync
npm run test:recommendations
npm run build
npm run start
```

`npm run test:quality` はChromeを使用するブラウザー回帰テストです。アプリを別のターミナルで起動し、URLを変えた場合は `BIJOUX_TEST_URL`、Chromeの実行ファイルを明示する場合は `BIJOUX_CHROME_PATH` を設定します。辞書・クイズはブラウザー内でテスト応答を使います。ビルド時のAPI URLが既定値と異なる場合は `BIJOUX_TEST_API` を同じ値に設定してください。

1.1では360pxと1440pxで29ページと31件の内部URLを確認しました。ローカル本番ビルドのホームをLighthouseのモバイル設定で測定した結果、Performanceは69から97、Accessibilityは100、Best Practicesは96から100、SEOは100でした。初回ガイドの選択はブラウザー内に保存され、ホームから変更できます。

写真の余白、見出しの階層、目次、記録画面の数値の見せ方を検討しました。 [Repetto](https://repetto.com/en/pages/vivre-lexperience-repetto) · [La Galerie Dior](https://www.galeriedior.com/en/galleries/la-galerie-dior) · [Kinfolk](https://www.kinfolk.com/) · [Aesop](https://www.aesop.com/) · [Oura](https://ouraring.com/)

パ辞書の用語と運動時の注意を確認しました。パ辞書の初期データの修正は新規セットアップ時に反映されます。 [American Ballet Theatreの辞書](https://www.abt.org/explore/learn/ballet-dictionary/) · [NHSの運動ガイド](https://www.nhs.uk/live-well/exercise/strength-and-flex-exercise-plan-how-to-videos/)

初期記事の論文日付はオンライン公開日です。 [NCBIの書誌データ](https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&id=36044424,36434768,25596964,22374636&retmode=json)

## PBLレポート用の実装資料

### 開発環境と選定理由

| 技術 | 確認したバージョンと用途 |
| --- | --- |
| Node.jsとNext.js | Windows上のNode.js 24.18.0、Next.js 16.5.0。App Routerで公開ページ、認証コールバック、権限が必要なサーバー処理を同じプロジェクトに配置 |
| ReactとTypeScript | React 19.3.1、TypeScript 5.9.3。画面状態とAPI境界を型で管理 |
| Chakra UIとEmotion | Chakra UI 3.37.0。既存のフォームや選択コンポーネントを日記・課題・クイズで再利用。ホーム、辞書、分析画面は共通のCSSと標準HTMLで組版・操作性を調整 |
| Supabase | `@supabase/supabase-js` 2.120.0、`@supabase/ssr` 0.12.7。メール認証、セッション、PostgreSQLのRLS、非公開Storage |
| MediaPipe | `@mediapipe/tasks-vision` 0.10.21。端末のブラウザー上で姿勢点を推定 |
| Web Pushとテスト | `web-push` 4.0.0でVAPID送信、Playwright Core 1.65.2でChromeの回帰テスト |
| バックエンド | FastAPIとPostgreSQLで既存辞書・クイズを提供。ScienceはNode.js・SQLiteを使いPubMedの候補と公開記事を管理 |

GoogleログインのOAuth 2.0はSupabase Authのプロバイダー経由です。コードにはGoogleログインとPKCEの認証コールバックがあり、独自のOAuthサーバーは実装していません。Googleを有効にするにはプロバイダー設定とリダイレクトURLの登録が必要です。メール登録、メール・パスワードでのログイン、パスワード再設定、ゲスト利用も用意しています。 [認証の設定](supabase/README.md)

### ディレクトリとコンポーネント

| 場所 | 役割 |
| --- | --- |
| `frontend/app/` | App Routerの画面。ページ別の役割とURLは冒頭の表に記載 |
| `frontend/app/compare/` | 比較画面、動画別の編集UI、姿勢推定、時間対応計算、関節角度グラフ |
| `frontend/app/learn/`、`quiz/`、`logs/` | 検証済みの同梱辞書と追加API、辞書連携のクイズ、端末内の日記 |
| `frontend/app/account/`、`api/account/` | セッション確認、利用者単位の端末保存、同意後のクラウド同期、サーバー側の本人確認 |
| `frontend/app/pause/`、`notifications/`、`growth/` | 期限起点の休憩タイマー、推薦、Push設定、活動記録の集計 |
| `frontend/app/science/`、`admin/`、`feedback/` | 記事の検索・閲覧、運営権限、匿名フィードバック |
| `backend/`、`backend/science/`、`supabase/` | 既存API、PubMedの取得・公開ワーカー、SQLマイグレーションとRLS |

### アルゴリズムと実装上の工夫

- **辞書**はUnicode正規化でラテン文字のアクセント差を吸収し、フランス語の照合規則で並べ替えます。同梱用語を先に表示し、既存APIの追加語と補足を統合します。お気に入りは端末内で管理し、用語クイズと日記への挿入は同じ用語IDを使います。
- **Practice**は動画ごとに元ファイルと別の区間を保存します。MediaPipeの姿勢点と関節角度を使い、骨盤中心・胴体の長さで特徴点を正規化して動き出し・終了の候補を検出します。等時間同期は区間の長さの比を利用し、DTWは端点を固定した動的計画法で時刻の対応を求めます。推定が不十分な場合は手動同期で調整できます。
- **Pause**の推薦は時間・環境などの除外条件と重み付きルールで実装しています。運動が終了した場合は端末内で保存します。負荷や医療効果を自動採点する仕組みはありません。
- **Science**はPubMedの取得候補をPMID・DOIで重複排除し、編集済みの記事を公開します。論文の日付とサイト上の更新日を区別し、運用者の確認後に公開します。
- **セキュリティ**ではRLSとサーバー側の認証を組み合わせ、ゲスト記録とアカウント記録を分離します。動画は個別のアップロード操作がない限りブラウザー内で処理されます。ブラウザー向け公開キーとサーバー専用の資格情報を別に管理します。

### 起動・再現・制限

前掲のローカル起動手順で `npm ci` と `npm run dev`、検証では `npm run typecheck`、`npm run lint`、`npm run build` を使います。別のターミナルから `npm run test:quality` と `npm run test:sync-browser` を実行すると、主要操作と長さの異なる動画の同期を再現できます。同期アルゴリズムだけを検証する場合は `npm run test:sync` を使います。

同梱辞書は確認済みの20語です。100語の目標、英語・フランス語の画面翻訳、実機ごとの姿勢推定の精度評価は未完了です。音声読み上げは端末のフランス語音声に依存します。接続先SupabaseのData APIでは個人記録、推薦、通知のテーブルを確認できておらず、SQL適用と本番の認証・同期・Web Push・Science日次稼働の検証が残っています。提供予定の宮殿風写真は、ファイルと施設の公開利用条件を確認した後に検討します。

公開前のローカル検証では、360pxと1440pxのChromeで29ページと71件の内部URLを確認し、辞書検索、お気に入り、クイズ、日記への遷移、Pauseの延期・停止・保存を実行しました。アカウントの画面操作は模擬応答、個人データと非公開動画の権限制御は隔離したローカルDBで確認しました。

辞書本体には写真と動画表示枠を設けていません。比較操作はPracticeへ移動して行います。既存の `backend/static/videos/` のお手本動画は削除せず、ローカル検証に使用しました。公開リポジトリや配信環境に載せる前に、素材ごとに公開・再配布の許諾を確認してください。

### Practiceの比較区間

比較区間は動画ごとに端末へ保存されます。復元するには同じ動画を選び直します。等時間同期は選択区間の両端を合わせ、DTWは区間内で対応する姿勢を推定します。AI開始同期は両方の動画に候補があり、有効な骨格が十分に取得できたときに適用します。サンプリングの上限は各動画240点です。映像の内容は端末で処理し、AI使用時はモデルと実行ファイルを取得します。

長さの異なる付属動画を使ったChromeでの確認は、アプリ起動後に別のターミナルで `npm run test:sync-browser` を実行します。`BIJOUX_TEST_URL` と `BIJOUX_CHROME_PATH` は上記と同じです。

全身映像でのMediaPipe・DTW・時系列グラフの確認には、RickyBennisonの「Basic single leg squat」を改変せずローカル試験に使用しました。サイト素材とリポジトリには収録していません。 [Wikimedia Commonsの原本](https://commons.wikimedia.org/wiki/File:Basic_single_leg_squat.webm) · [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)

## Vercelの環境変数

Vercelの **Root Directory** は `frontend`、Node.jsは **24.x** にします。下表のキーは対象環境に設定します。`NEXT_PUBLIC_` は公開され、ビルド時に読み込まれます。

| 変数 | 用途 |
| --- | --- |
| `NEXT_PUBLIC_API_URL` | パ辞書とクイズを提供する公開HTTPSのFastAPI URL |
| `NEXT_PUBLIC_SUPABASE_URL`、`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase Authとアカウント同期の公開設定 |
| `NEXT_PUBLIC_BIJOUX_GOOGLE_ENABLED` | Googleプロバイダーの設定・検証後に `1` |
| `SCIENCE_API_URL` | Next.jsサーバーから到達できるScienceの配信URL。未設定時は同梱記事 |
| `SUPABASE_SERVICE_ROLE_KEY` | アカウント削除、非公開メディア削除、通知API。サーバー専用 |
| `WEB_PUSH_PUBLIC_KEY`、`WEB_PUSH_PRIVATE_KEY` | VAPID鍵の組。秘密鍵はサーバー専用 |
| `WEB_PUSH_SUBJECT`、`WEB_PUSH_CRON_SECRET` | 送信元連絡先とCronの認証トークン。トークンはVaultと一致させる |

FastAPIは別途稼働させ、`DATABASE_URL`、`PUBLIC_BASE_URL`、`CORS_ORIGINS` を設定します。公開環境のCORS許可先にはbijouxの公開オリジンを指定します。旧共有の日記・TODOと辞書動画の更新APIを運用者が利用する場合のみ、FastAPIに `LEGACY_DATA_OPERATOR_TOKEN` を設定します。

## SupabaseとScienceの運用

| 設定・SQL | 有効になる機能 |
| --- | --- |
| [Account](supabase/README.md) と [202612030001](supabase/migrations/202612030001_bijoux_accounts.sql) | 個人データのRLS、非公開動画、認証と同期。AuthのSite URL、許可リダイレクトURL、確認・再設定メール用SMTPを設定 |
| [202612030002](supabase/migrations/202612030002_pause_personalization.sql) | 個別化推薦のクラウド同期。推薦自体は端末内で利用可能 |
| [202612030003](supabase/migrations/202612030003_pause_web_push.sql) と [通知運用](supabase/WEB_PUSH.md) | 通知予定・端末・送信キュー。Cron、pg_net、VaultとHTTPSの配信ルートを設定 |
| [202612030004](supabase/migrations/202612030004_bijoux_operations.sql) と [運営管理](supabase/OPERATIONS.md) | 匿名フィードバック、同意制の利用集計、管理者、Pauseカタログ。Scienceの編集には両サーバーに `SCIENCE_ADMIN_SECRET` を設定 |
| [Science運用](backend/science/README.md) | Node.jsの公開記事API、PubMedワーカーと永続SQLite。サーバーの `NCBI_EMAIL` が必要。APIキーとAI下書きは任意 |

`frontend` の `npm run check:supabase` は公開キーでAuthと3件のスキーマの目印を読み取り専用で確認します。既存の同名テーブルは適用前に構造を照合し、適用履歴はSupabase DashboardまたはCLIで確認してください。

## 公開前に実環境で確認すること

- 2つのアカウントで登録・メール認証・ログイン・再設定を行い、別ブラウザーで同期とRLSを確認する。
- 配置先からFastAPIのパ辞書・クイズ・動画にアクセスできることを確認する。
- Scienceのワーカーを起動し、PubMed取得から編集者承認・公開まで確認する。
- Chrome、Edge、Android、ホーム画面に追加したiPhoneで、閉じた状態での通知受信、端末解除、ログアウト後の停止を確認する。
- プライバシーポリシーと利用規約を、運用主体・実際の保存期間・問い合わせ先に合わせて確認する。
- `.env.local`、サービスキー、VAPID秘密鍵、Cron認証情報をコミットしない。実際に公開する前に差分と利用する環境を確認する。
