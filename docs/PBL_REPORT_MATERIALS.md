# bijoux 1.1 — PBL最終レポート用 開発資料

調査日 2026年12月7日（日本時間）。基準コミット `eaa152f` に、調査開始時の作業ツリーの差分（Learn・クイズの復元等）を含む。GitHubから取得した同じコミットに作業ツリーの差分が含まれるかは、発表・提出時に確認する。今回の実行結果は [PBL_TEST_RESULTS.md](PBL_TEST_RESULTS.md) を参照。

**状態の読み方** — 「実装済み」は現行の通常の入口からコードが接続されていること、「動作確認済み」は今回指定条件で実行できたこと、「未確認」は実装はあるが該当条件を実行していないか確認できなかったこと、「未実装」は現行の通常の入口に該当機能がないことを示す。確認済みの範囲を本番・別端末に一般化しない。

## 1. 開発環境

| 項目 | 確認した値・用途 |
| --- | --- |
| OS・シェル | Windows x64、OSビルド 10.0.26300.9974、PowerShell。Windowsの表示上の製品名・エディションは未確認 |
| エディター | Visual Studio Code 1.116.0 x64。拡張機能は未調査 |
| Node.js・npm | 24.18.0、11.16.0。PowerShellで `npm.ps1` が制限される構成では `npm.cmd` を使う |
| Next.js / React / React DOM | 16.5.0 / 19.3.1 / 19.3.1 |
| TypeScript | 5.9.3（ロックファイル。宣言範囲は `^5`） |
| Python | 現ターミナルのPATHに `python`・`py` が見つからず実バージョン未確認。旧FastAPIを再現するときは Python 3.11以上を用意し、導入時の `python --version` を記録する。現行の通常画面には不要 |
| Git・GitHub | Git 2.55.0.windows.2。GitHubリポジトリは [Sherry-misato/bijoux](https://github.com/Sherry-misato/bijoux)。Gitはバージョン管理、GitHubは共有とVercel連携候補 |
| UI | Chakra UI 3.37.0（宣言 `^3.2.3`）、Emotion 11.14.0（宣言 `^11.13.3`）。独自CSSと併用 |
| 姿勢・認証・通知 | `@mediapipe/tasks-vision` 0.10.21、`@supabase/supabase-js` 2.120.0、`@supabase/ssr` 0.12.7、`web-push` 4.0.0 |
| 検証 | ESLint 9.39.5、`eslint-config-next` 16.5.0、`playwright-core` 1.65.2、Node.js標準 `node:test`。ブラウザーはEdge 158.0.4370.61 |
| Science | Node.js標準の `node:http`・`node:sqlite`、PubMed/NCBI E-utilities。下書き機能のOpenAI APIは任意 |
| 旧バックエンド | FastAPI 0.165.1、Uvicorn 0.55.0、SQLModel 0.0.50、psycopg 3.3.9、python-dotenv 1.2.4、python-multipart 0.0.34 は要求ファイル記載値。導入・実行バージョンは未確認。Composeは PostgreSQL 16 |

根拠は [frontend/package.json](../frontend/package.json)、[package-lock.json](../frontend/package-lock.json)、[backend/requirements.txt](../backend/requirements.txt)、[docker-compose.yml](../docker-compose.yml)。npmライブラリは宣言範囲とロックされた実バージョンを区別した。

## 2. 必須課題

### 2.1 Next.js

**採用理由として説明できること** — App Routerで画面・共通レイアウト・認証コールバック・サーバー処理を一つのTypeScriptプロジェクトに配置できる。辞書・クイズは静的に配信し、動画や端末保存を扱う画面はクライアントで動作させ、管理・認証にはサーバー側の権限判定を使える。実装上の利点から整理した説明であり、開発当初の意思決定記録に代わるものではない。

```text
bijoux/
  frontend/
    app/
      layout.tsx, page.tsx, providers.tsx, globals.css
      compare/ learn/ quiz/ logs/ todo/ pause/ science/ growth/ profile/
      account/ auth/ api/ admin/ settings/ components/ notifications/ operations/
    public/            アイコン、Service Worker、オフライン案内、辞書動画
    scripts/           接続確認・Playwright検証
  backend/
    main.py, models.py, seed.py, database.py    旧API
    science/           文献取得・編集・公開API
  supabase/
    migrations/ cron/ tests/
```

`app/page.tsx` → `/`、`app/compare/page.tsx` → `/compare` のようにフォルダーでURLを構成する。`science/[id]/page.tsx` は動的セグメントで、同梱記事のIDを `generateStaticParams` で生成する。`auth/callback/route.ts` の `GET`、`api/account/records/route.ts` の `GET`・`POST` はHTTP処理。 `next/link` で遷移し、`SiteNav` は `usePathname` で現在位置を示す。`layout.tsx` の共通枠にアカウント・表示モード・PauseのProviderを配置し、画面による状態共有を行う。動画画面などはユーザー入力、DOM API、端末ストレージを用いるためクライアントコンポーネントにする。

`frontend/app/components/SiteNav.tsx` の抜粋。

```tsx
const pathname = usePathname();
// destinations の各項目を描画する Link の一部
<Link
  key={href}
  href={href}
  prefetch={false}
  aria-current={pathname === href ? "page" : undefined}
  data-active={routes.some((route) => route === pathname)}
>
  {label}
</Link>
```

```powershell
Set-Location frontend
npm.cmd ci
npm.cmd run dev
# 本番相当では npm.cmd run build の後に npm.cmd run start
```

### 2.2 UI library

Chakra UI v3とEmotionを使用。フォームと回答操作で既存の選択・入力部品を再利用できる点を採用理由として説明できる。`components/LegacyComponents.tsx` は `<ChakraProvider value={defaultSystem}>` を提供し、`quiz/layout.tsx`、`logs/layout.tsx`、`todo/layout.tsx` で利用する。クイズの `Box`、`Container`、`Heading`、`Text`、`Stack`、`Button`、`RadioGroup` が例。RadioGroupの非表示入力とインジケーターで、排他的な選択を表現する。

`frontend/app/quiz/page.tsx` の抜粋（選択肢の繰り返し部分）。

```tsx
<RadioGroup.Item key={idx} value={String(idx)}>
  <RadioGroup.ItemHiddenInput />
  <RadioGroup.ItemIndicator />
  <RadioGroup.ItemText>{choice}</RadioGroup.ItemText>
</RadioGroup.Item>
```

ホーム、辞書、比較では標準HTMLと `globals.css`・`compare/practice.css` を主に使う。明朝体、ボルドーとアイボリーの変数、細い罫線、コンテンツ幅、モバイルの一列化は独自CSSが担当する。例は `learn/page.tsx` の `<details>`・`<summary>` と `globals.css` の `.dictionary-entry`。共通の `PageHeader` とUIライブラリを必要な画面で組み合わせる。

### 2.3 OAuth 2.0とアカウント認証

**Googleログインはコード上で実装済み。Google実アカウントでの往復は未確認。** Supabase AuthがGoogleを外部プロバイダーとして扱い、bijouxはアプリ側の開始・コールバック・セッション利用を実装する。メール・パスワード登録とログイン、確認メール、再設定、ゲスト利用もある。独自のOAuth認可サーバーは未実装。

1. `/login` または `/signup` の `AuthForm.tsx` で、接続設定があり `NEXT_PUBLIC_BIJOUX_GOOGLE_ENABLED=1` のとき、Googleログインを開始する。登録画面では規約同意が必要。
2. `account/browser.ts` は `@supabase/ssr` の `createBrowserClient` を利用。アプリは `redirectTo` に自分の `/auth/callback` を指定する。
3. ブラウザーがSupabase AuthからGoogleへ移動する。Googleの戻り先は **Supabase側の** `/auth/v1/callback`。SupabaseがGoogle側の認可コードを処理し、**アプリ側の** `/auth/callback?code=...` へ戻す。
4. `auth/callback/route.ts` はPKCEのコードを `exchangeCodeForSession` で交換する。`account/server.ts` の `createServerClient` がCookieを扱い、成功時は `/profile`、再設定時は `/reset-password` へ移動する。失敗時は `/login?auth_error=1` に戻る。
5. メールでは `signUp`、`signInWithPassword`、`resetPasswordForEmail`、`updateUser` を使う。別端末用のメールテンプレートを選ぶ場合は、`auth/confirm/route.ts` が `verifyOtp({ token_hash, type })` を実行する。保護対象のAPIは `auth.getUser()` で本人を確認する。

```ts
// AuthForm.tsx
const callback = window.location.origin + "/auth/callback";
const { error } = await client.auth.signInWithOAuth({ provider: "google", options: { redirectTo: callback } });
// auth/callback/route.ts の if (client && code) 内
const { error } = await client.auth.exchangeCodeForSession(code);
if (!error) return NextResponse.redirect(new URL(next, url.origin));
```

**設定と確認方法**

1. Google CloudのGoogle Auth Platformで同意画面とウェブ用OAuthクライアントを設定。開発・公開のアプリオリジンを登録し、Authorized redirect URIsにSupabase Dashboardが示す `https://<project-ref>.supabase.co/auth/v1/callback` を入れる。テスト公開時は利用するアカウントをテストユーザーにする。
2. Supabase AuthでGoogleを有効化し、GoogleのクライアントIDとシークレットを登録する。AuthのSite URLをアプリのURLにし、ローカルと公開先の `/auth/callback` および `/auth/callback?flow=recovery` を許可する。
3. Next.jsにSupabase公開URL・公開キーとGoogle有効化フラグを設定して再起動または再ビルド。メールを提供する場合はEmailプロバイダー、確認メールと運用SMTPも構成する。
4. 別のブラウザープロファイルでGoogleログインを開始し、同意後にプロフィールへ戻ること、再読み込み後もログインすること、ログアウト後に保護APIが使えないことを確認。続けてメール登録・確認と再設定を別経路で確認する。認証コードやCookieを撮影・掲載しない。

詳細は [リポジトリの認証設定](../supabase/README.md)、[SupabaseのGoogleログイン](https://supabase.com/docs/guides/auth/social-sign-in/auth-google)、[リダイレクトURL](https://supabase.com/docs/guides/auth/redirect-urls)。

## 3. 独自機能

下表の `app/` は `frontend/app/`、`public/` は `frontend/public/`。各行のコード欄には主要な式・関数を記載した。確認手順は再現用で、今回の実施範囲は [テスト結果](PBL_TEST_RESULTS.md) に記録した。

| 機能・状態 | ①目的 | ②実装・③使用技術 | ④パス・⑤主要コード | ⑥確認方法 | ⑦工夫・⑧制限 |
| --- | --- | --- | --- | --- | --- |
| スポーツ選択 — **独立画面は未実装** | 練習目的に合わせて入口を選ぶ | ホームに利用目的選択があり、バレエ・スポーツの目的から共通の動画比較へ移動。React・端末保存 | `app/HomePage.tsx`、`app/i18n/ja.ts` の `practice` に `href: "/compare"` | ホームで利用目的を変え、動画比較を開く。 `/sports` は404 | 目的に応じた案内を提供。競技別ルートや分析ルールは現行にない |
| 動画比較 — 実装済み | 見本と自分の動作を比較 | 2本のローカルファイルをObject URLとHTMLVideoElementで再生 | `app/compare/page.tsx` の `useClip`、`Comparison`、`Preview` | 2本を選び、シーク・再生・停止を試す | 動画は端末内で処理。再生できる形式はブラウザーのコーデック依存 |
| 動画の重ね合わせ — 実装済み | 同一画面で動きの違いを見る | 横並びと重ね表示の切り替え。CSSでレイヤー・合成モード | `app/compare/page.tsx` の `sideBySide` と `mixBlendMode: blend`、`practice.css` | 2本を選び、重ね表示と合成モードを切り替える | 手動の視覚比較。カメラの位置・縮尺の違いで見え方が変わる |
| 透明度調整 — 実装済み | 重なった映像を見分ける | スライダーのReact状態を上層動画に反映 | `app/compare/page.tsx` の `opacity: opacity / 100` | 重ね表示中に値を最小・中間・最大へ移動 | 端の値は一方の確認に使える。横並び時の透明度調整ではない |
| 再生速度調整 — 実装済み | 比較しやすい速さで再生 | `playbackRate`、全体倍率と手動時の個別倍率、同期モードの速度補正 | `app/compare/page.tsx` の `modelRate`、`playFrom`、`follow`。 `sync-math.ts` の `limits` | 比較を開始し、全体速度と手動個別速度を変更する | 極端な速度を検知。許容範囲はコードとブラウザー双方に依存 |
| 動画トリミング — 実装済み | 比較対象区間を選ぶ | 時刻入力、ハンドル、サムネイル、区間プレビューと端末保存 | `app/compare/TrimEditor.tsx` の `adjust`・`playRange`、`sync-math.ts` の `trimRange`、`page.tsx` の `saveClip` | 2本別々に開始・終了を指定して保存し、同じ動画を選び直す | 元ファイルを再エンコードせず区間情報を保存。元動画の切り出しファイル出力はない |
| 動き出しの同期 — 実装済み | 開始時刻やテンポの差をそろえる | 通常、手動、AI開始、等時間、DTWの各モード。開始候補を時系列の変化で検出 | `app/compare/page.tsx` の `autoSync`・`mappingFor`・`move`、`sync-math.ts` の `detectMotion`・`linearMap`・`mapTime`・`warp`、`pose-series.ts` | 長さの異なる動画で手動・等時間を試し、全身が映る映像でAI開始・DTWを別に試す | DTWは端点固定かつ単調な時刻対応。姿勢不足や対応不能なら手動へ。実映像での誤差評価は未実施 |
| MediaPipe姿勢推定 — 実装済み・今回の実推論未確認 | フレームから骨格点を得る | Pose Landmarker Lite、CPU、IMAGEモード、1人。WASMとモデルを外部取得しブラウザーでフレームを推論 | `app/compare/pose-engine.ts` の `loadPoseEngine`・`detector.detect(video)`、`PoseLayer.tsx`、`pose-series.ts` | 全身が映る動画で分析を有効にし、骨格表示と時系列取得を確認 | 利用時だけ動的import。遮蔽・見切れ・照明、端末性能や外部ファイルに依存 |
| 関節角度の計算 — 実装済み・計算単体確認済み | 左右の膝・肘など10箇所の違いを観察 | 隣接する2ベクトルの内積から2D/3D角度。2Dは画像の縦横を補正 | `app/compare/pose-math.ts` の `angle`・`measure`・`difference`、`PoseReport.tsx` | `npm run test:pose`。実映像では2D/3D切替、角度差、欠測を確認 | visibility 0.55未満や退化ベクトルは欠測。3Dはモデル推定値で、臨床計測や精度保証は未実施 |
| パ辞書 — 実装済み | パの名称・動き・注意を調べる | 同梱20件。仏語名、日本語名、意味を検索。詳細、お気に入り、お手本4本 | `app/learn/page.tsx` の `DictionaryEntry`、`terms.ts` の `normalize`、`legacy-data.json`、`public/dictionary-videos/` | Learnから `plie` を検索し、詳細・使用場面・動画を開く | アクセント差を吸収、旧4件の原文を維持。辞書内での動画アップロード差し替えと重ね比較は未移植 |
| クイズ — 実装済み | 語義・動きの復習 | 旧版の3問と用語別問題、選択式と即時採点 | `app/quiz/page.tsx` の `QuizRoute`・`handleSubmitAnswer`、`legacy-data.json` | 全問を回答し、誤答の正答表示・得点・再挑戦。辞書から用語別クイズに遷移 | 採点は端末内で完結。試験用の正答秘匿やサーバー成績保存はない |
| レッスン日記 — 実装済み | 日付と練習の気づきを残す | 作成・編集・削除、端末保存、同意後の同期とGrowthの集計 | `app/logs/page.tsx`、`app/lib/api.ts` の `createLog`・`updateLog`・`deleteLog`、`account/device.ts` | 日記を作成して再読み込み、編集・削除、辞書リンクから用語挿入、カレンダー表示 | 辞書と用語IDを共有。ゲストデータは現在のブラウザーに限定 |
| TODO — 実装済み | 次回の課題を管理 | 追加、完了切替、削除をlocalStorageで管理 | `app/todo/page.tsx`、`app/lib/api.ts` の `createTodo`・`updateTodo`・`deleteTodo` | 課題を追加し、完了・再読み込み・削除 | 日記と同じ端末保存基盤を利用。TODOのクラウド同期は未実装 |
| Pause — 実装済み | 作業中に運動休憩を取る | 曜日・時間帯・間隔、延期・停止、運動タイマー、履歴と自己評価 | `app/pause/PauseProvider.tsx`、`pause-data.ts` の `nextAllowed`・`schedule`・`advance`、`ExerciseMenu.tsx` | 予定を設定して延期・停止。運動を完了して履歴を確認 | 期限時刻から状態を計算。タブを閉じた状態には別途Web Pushの設定が必要 |
| Science — 同梱閲覧とサービス実装済み、外部取得・編集運用は未確認 | 運動と休息の研究を参照する | 同梱4件、検索・並べ替え・保存。Node/SQLiteワーカーがPubMed候補を集め、確認済み記事を公開 | `app/science/ArticleIndex.tsx`、`published.ts` の `publishedArticles`、`backend/science/{index,store,worker,sources}.mjs` | 記事の検索・詳細・保存。別環境で配信APIと候補取得・承認を確認 | PMID・DOIで重複排除し、論文日とサイト掲載日を区別。取得やAI下書きだけでは公開されない |
| Growth — 実装済み | 活動を振り返り目標を追う | 練習・休憩・日記・Science履歴の統合、日週月の目標、カレンダー、CSV | `app/growth/useGrowth.ts`、`growth-data.ts` の `activities`・`metricValue`・`downloadCsv`、`GrowthDashboard.tsx` | 日記や休憩を記録し、Growthの該当日と集計を確認 | ローカルで集計。複数端末で一致させるには対象データの同期が必要 |
| 個別化運動推薦 — 実装済み・単体確認済み | その場で行える運動を提示 | 時間、姿勢、環境、経験などで除外し、好み・履歴・状況・多様性を重み付け | `app/pause/rank-recommendations.ts` の `rankRecommendations`、`recommendation-config.ts`、`RecommendationPanel.tsx` | `npm run test:recommendations`。座位・時間・中止条件を変えて候補を比較 | 選定理由を表示する説明可能なルール方式。学習モデル・医学的適応判定・効果検証は未実装 |
| Supabase保存 — 実装済み・接続環境未確認 | ログイン利用者のデータを分離・同期 | Supabase Auth、PostgreSQLのRLS、同意別同期、IndexedDBとオプトインの非公開Storage | `app/account/device.ts` の `scopedKey`、`api/account/records/route.ts` の `getUser`・書込RPC、`account/media.ts`、SQL 001–002 | 検証用2アカウントで端末間同期と相互閲覧不可を確認 | ローカル優先・衝突検出。動画アップロードは別操作、上限50MB、署名URLは5分。全機能が同期対象ではない |
| PWA — 実装済み、実機インストール未確認 | ホーム画面から起動し、通信断を案内する | Web App Manifest、Service Worker、更新通知 | `app/manifest.ts` の `display: "standalone"`、`notifications/PwaUpdates.tsx`、`public/sw.js` の `install`・`fetch` | HTTPSまたはlocalhostで登録とmanifestを確認。オフラインに切替後、再遷移する | オフラインシェルは案内とアイコンのみ。ログイン画面や個人データのレスポンスをキャッシュしない |
| Web Push — 実装済み、実配信未確認 | タブを閉じても休憩を通知 | PushManager、Service Worker、VAPID、Supabase Cronとキュー、Next.js Nodeルート | `app/notifications/push-client.ts` の `registerDevice`、`push-server.ts` の `deliverPush`、`app/api/notifications/dispatch/route.ts`、`public/sw.js`、SQL 003とCron | 端末登録、テスト通知、定期通知、端末解除、ログアウト後の確認 | 重複や期限切れを抑える。HTTPS・対応OS・通知許可・公開の定期処理が必要。配送受付とOS表示は別 |
| 管理者機能 — 実装済み、管理者実環境未確認 | フィードバック、集計、記事・ポーズを運営管理 | AuthユーザーとDBロールで許可。管理画面、CSV、Server Actions、Scienceへのサーバー間認証 | `app/admin/{page.tsx,actions.ts,export/route.ts}`、`operations/server.ts` の `adminAccount` と `bijoux_is_admin`、SQL 004 | 一般・ゲストの403と管理者の閲覧を別プロファイルで試し、検証用記事を公開・非公開にする | UIに加えサーバー側で判定。集計は同意ベース、フィードバック一覧と出力は直近500件 |

### 主要コードの抜粋

`compare/page.tsx` の `mappingFor` で等時間モードは「自分の区間長 ÷ お手本の区間長」を使う。DTWの時刻対応は `warp` で作り、再生時は `mapTime` で補間する。

```ts
const ratio = next === "equal" ? length(second) / length(first) : next === "manual" ? individual[1] / individual[0] : 1;
return linearMap(first, second, ratio, next === "manual" ? offset : 0);
```

`compare/pose-math.ts` の角度計算。浮動小数の丸めでも逆余弦の定義域から外れないようにする。

```ts
const magnitude = Math.hypot(...u) * Math.hypot(...v);
if (!Number.isFinite(magnitude) || magnitude <= Number.EPSILON) return null;
const cosine = u.reduce((sum, component, index) => sum + component * v[index], 0) / magnitude;
return Math.acos(Math.max(-1, Math.min(1, cosine))) * 180 / Math.PI;
```

`pause/rank-recommendations.ts` の候補停止条件と正規化スコアの生成。

```ts
if (context.stop || !Number.isFinite(preferences.minutes) || preferences.minutes <= 0) return [];
// 除外条件を適用し、利用可能な評価軸を加重集計した後
return [{ exercise, score: total ? sum / total : 0, reasons }];
```

## 4. システム設計

```mermaid
flowchart LR
  U[利用者のブラウザー] --> N[Next.js App Router]
  U --> D[localStorage と IndexedDB]
  U --> M[MediaPipe WASM とモデル取得]
  N --> A[Supabase Auth]
  A <--> G[Google OAuth]
  N --> P[Supabase PostgreSQL / RLS]
  U --> S[Supabase 非公開 Storage]
  N --> J[Science Node.js API]
  J --> Q[SQLite]
  E[Science 取得ワーカー] --> Q
  E --> B[PubMed E-utilities]
  E -. 任意の下書き .-> O[OpenAI API]
  C[Supabase Cron] --> N
  N --> W[Web Push配信]
  W --> U
```

- **公開データ** — Next.jsが同梱された辞書・クイズ・初期Science記事を配信する。Science接続時はNext.jsサーバーが配信APIを取得する。通常は同梱データのフォールバックと5分再検証があり、管理公開モードでは非公開にした記事が復活しないようフォールバックを無効にする。
- **個人データ** — 操作を端末に反映し、アカウント別の保存キーで分離。同期に同意した対象をNext.jsの認証済みRoute HandlerからSupabaseへコミットする。DB側で所有者を制限し、版の衝突時は未同期データを保持。動画はIndexedDBに保存でき、クラウド保存は明示操作で非公開Storageへ送る。
- **動画分析** — 動画ファイル → Object URL → ブラウザーのデコード → フレーム → MediaPipe → 関節角度と姿勢時系列 → 同期・グラフ・保存。外部取得はWASM（jsDelivr）とモデル（Google Cloud Storage）。通常の分析処理で動画ファイルをAPIへ送信する処理はない。
- **通知** — 設定・端末登録 → Supabase → Cron/pg_net → HTTPSのdispatchルート → キュー処理とWeb Push → Service Workerが通知表示。通知からPauseに遷移可能。
- **旧系統** — `backend/main.py` のFastAPI、SQLModel、PostgreSQLは旧共有API。現行Learn・Quiz・Logs・TODOの通常の画面は別構成。旧共有ログ・TODOや動画更新には運用者トークンが必要。
- **権限と防御** — Cookieセッションとサーバー側 `getUser()`、書込系の同一オリジン検査、許可したテーブル・入力形式の検証、DBのRLS、所有者フォルダーのStorage規則、5分の署名URL、管理者RPC、Cron用Bearerと配信先検証を使う。公開キーとサービスロール・OAuthクライアントシークレット・VAPID秘密鍵は保管先を分ける。これらはコードで確認した対策で、侵入試験や本番監査の実績は今回の範囲外。

## 5. 第三者による再現手順

### 5.1 ゲストモードで起動

Git、Node.js 24、対応ブラウザーを用意する。以下はWindows PowerShell。macOS/Linuxでは `npm.cmd` を `npm` に読み替える。リポジトリの可視性に応じて認証済みのGit環境を使う。レポートと同じ状態を再現するには、提出対象のコミットと辞書データ・動画の有無を確認する。

```powershell
git clone https://github.com/Sherry-misato/bijoux.git
Set-Location bijoux
git rev-parse HEAD
Set-Location frontend
node --version
npm.cmd --version
npm.cmd ci
npm.cmd run dev
```

`http://localhost:3000` を開く。ゲストでの辞書、クイズ、練習比較、記録、休憩、同梱Science記事には外部DBの設定は不要。モデル推論の初回にはWASMとモデル取得が必要。本番相当の起動は開発サーバーを停止し、`npm.cmd run build` → `npm.cmd run start`。

### 5.2 アカウント、アプリDB、通知・管理を有効にする

1. 検証用Supabaseプロジェクトを作成する。SQL Editorで `supabase/migrations/` の下記ファイルを昇順に適用し、結果を記録する。既存環境では同名テーブルの定義と適用履歴を確認する。

   | 順序 | ファイル | 役割 |
   | --- | --- | --- |
   | 001 | [202612030001_bijoux_accounts.sql](../supabase/migrations/202612030001_bijoux_accounts.sql) | 個人レコード、所有者RLS、非公開ストレージ、同期用RPC |
   | 002 | [202612030002_pause_personalization.sql](../supabase/migrations/202612030002_pause_personalization.sql) | 推薦設定と推薦履歴 |
   | 003 | [202612030003_pause_web_push.sql](../supabase/migrations/202612030003_pause_web_push.sql) | 通知設定、端末、配信キュー |
   | 004 | [202612030004_bijoux_operations.sql](../supabase/migrations/202612030004_bijoux_operations.sql) | 管理者、同意制の利用状況、フィードバック、ポーズカタログ |

2. `frontend` で `Copy-Item .env.example .env.local` を実行する。すでにある場合は既存値を確認して必要項目だけ編集する。以下の名前はリポジトリの例に対応する。値は各環境の管理画面や鍵保管先で設定する。

   | 変数 | 用途・設定先 |
   | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Next.js。SupabaseのプロジェクトURLと公開キー |
   | `NEXT_PUBLIC_BIJOUX_GOOGLE_ENABLED` | OAuth設定後にNext.jsで `1` |
   | `SUPABASE_SERVICE_ROLE_KEY` | Next.jsサーバーのみ。アカウント削除・通知で使用 |
   | `WEB_PUSH_PUBLIC_KEY`, `WEB_PUSH_PRIVATE_KEY`, `WEB_PUSH_SUBJECT`, `WEB_PUSH_CRON_SECRET` | Next.jsサーバー設定。VAPID鍵ペア、連絡先、Cron専用トークン。公開鍵のみ登録処理からブラウザーへ配布 |
   | `SCIENCE_API_URL` | Next.jsサーバーから到達できる記事配信サーバー |
   | `SCIENCE_ADMIN_SECRET` | 編集を有効化する場合、Next.jsとScienceの両サーバーで同一の32文字以上の値 |

3. §2.3どおりSupabase AuthのSite URL、許可リダイレクト、メール運用、必要ならGoogleを設定して再起動。 `npm.cmd run check:supabase` で公開キーによるAuthとSQL 001–003の目印を読み取り確認する。認証後のRLS試験は2アカウントまたは検証DBで [account_rls.sql](../supabase/tests/account_rls.sql) を実行する。接続チェックだけでは認証成功・全ポリシー・SQL 004を確認できない。
4. Pushを使う場合は `frontend` で `npx.cmd web-push generate-vapid-keys` を実行し、出力を秘密保管先へ保存する。検証用Supabaseで Cron と `pg_net` を有効にし、Vaultに `bijoux_web_push_url`（`https://<app-host>/api/notifications/dispatch`）と `bijoux_web_push_cron_secret` を作成して、[pause_web_push.sql](../supabase/cron/pause_web_push.sql) を適用する。VaultのトークンはNext.jsと合わせる。次にテスト通知を送る。 [通知設定の詳細](../supabase/WEB_PUSH.md)
5. 管理者の明示的な付与は、本人を確認した検証用ユーザーUUIDを運用者が `public.admin_roles (user_id)` に登録して行う。通常ユーザーは403、登録した管理者は画面を開けることを確認する。 [運営管理](../supabase/OPERATIONS.md)

### 5.3 Scienceサービスを起動

リポジトリのルートから実行。読み取り配信だけなら追加のnpm依存やNCBIの資格情報は不要。

```powershell
node backend/science/index.mjs serve
# 別ターミナルから配信APIを確認
Invoke-RestMethod http://127.0.0.1:8011/science/articles
```

`frontend/.env.local` に `SCIENCE_API_URL=http://127.0.0.1:8011` を設定し、Next.jsを再起動。自動取得の検証は次の順で行う。

```powershell
Copy-Item backend/science/env.example backend/.env.science
# NCBI_EMAIL を運用連絡先に設定し、必要に応じて他のキーを追加
node --env-file=backend/.env.science backend/science/index.mjs tick
node --env-file=backend/.env.science backend/science/index.mjs list
node --env-file=backend/.env.science backend/science/index.mjs serve
```

`SCIENCE_RUN_WORKER=1` は `serve` に日次取得処理を併設する。分ける場合は `node --env-file=backend/.env.science backend/science/index.mjs worker`。設定の `NCBI_API_KEY` は任意。`OPENAI_API_KEY` と `OPENAI_MODEL` は任意の編集用下書き、`SCIENCE_DB_PATH` は永続DBパス、`SCIENCE_HOST`・`SCIENCE_PORT` は待受。既定のSQLiteは `backend/.science-data/journal.sqlite`。配信・編集・取得が同じDBを見ることを確認する。 [Science運用](../backend/science/README.md)

### 5.4 旧FastAPIを別途再現する場合

この手順は現行辞書の再現には不要。Docker、Compose、Python 3.11以上を用意する。`docker-compose.yml` は開発用の既定値を含むため、公開用のDBと接続情報は別に設定する。

```powershell
# リポジトリルート
docker compose up -d db
Set-Location backend
python --version
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
Copy-Item .env.example .env
# .env で DATABASE_URL、CORS_ORIGINS、PUBLIC_BASE_URL を設定
.\.venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8000
# 別ターミナル
Invoke-RestMethod http://127.0.0.1:8000/pas
Invoke-RestMethod http://127.0.0.1:8000/quiz
```

起動時にSQLModelがテーブルを作成し、空の場合に旧辞書・クイズのseedを投入する。`DATABASE_URL` は対象PostgreSQL、`CORS_ORIGINS` はクライアントのオリジン、`PUBLIC_BASE_URL` は動画URLの基点。`LEGACY_DATA_OPERATOR_TOKEN` は旧共有ログ・TODO・動画更新を運用者が使う場合のみ。FastAPIとDBの起動は今回の環境では未確認。

## 6. 実行・動作確認

実行コマンドと結果、終了コード、端末条件、未確認項目は [PBL_TEST_RESULTS.md](PBL_TEST_RESULTS.md) に保存した。`npm run test:sync` の数理ロジックと `npm run test:sync-browser` の実ファイル再生は別の証拠として扱う。Supabaseの疎通やGoogleの実認証まで成功したという記述は避け、現地の再検証で状態を更新する。

## 7. 追加課題

### Vercel・バックエンドの公開

公開権限のある担当者が、VercelでGitHubリポジトリをImportし、Framework PresetをNext.js、Root Directoryを `frontend`、Node.jsを24.xに設定する。§5.2の必要な変数をProduction/Preview/Developmentに配置し、対象コミットをビルドする。`NEXT_PUBLIC_` の変更は新しいビルドに反映する。プレビューでもOAuthを使う場合は具体的なアプリURLをSupabaseの許可一覧に登録する。 [Vercel Git連携](https://vercel.com/docs/git) · [Vercel環境変数](https://vercel.com/docs/environment-variables)

Scienceの配信と常駐ワーカーは、Node.jsが動く別ホストに永続SQLiteディスクを割り当てて稼働させる。前段のリバースプロキシ等でHTTPSを提供し、継続稼働と再起動を管理する。Next.jsから `SCIENCE_API_URL` へ接続できることを確認する。旧FastAPIが運用上必要な場合も、永続PostgreSQLと動画置き場を備えた別ホストでHTTPS公開し、CORSと動画配信元を実URLに設定する。Vercelに常駐ワーカーを置く構成は採っていない。

公開後はビルドログとデプロイしたGit SHAを記録し、PC・スマートフォンで辞書動画、クイズ、比較、Scienceリンク、ゲスト記録を確認する。次にメールとGoogleでの認証往復、2アカウントのデータ分離、管理者403と許可、Pushの登録・受信・解除を検証する。今回は公開操作を実施していない。

### PWAの検証

1. Chromium系DevToolsの **Application → Manifest** で名称、`start_url`、スコープ、192/512pxアイコンを確認。 **Service Workers** で `/sw.js` の登録・制御状態を確認する。
2. ネットワークをOfflineにして通常ページへ再遷移し、オフライン案内とオンライン復帰を確認。Cache Storageに個人画面やAPI応答が保存されていないことを確認する。
3. AndroidとiPhoneでホーム画面に追加し、スタンドアロン起動を確認する。通知は同じ端末で実際に許可し、端末登録、OS表示、アプリ遷移、登録解除を別々に記録する。

### 同期精度を評価する実験案（未実施）

1. 同じ動作を収録し、同一映像に既知の開始ずれ（例 0.25秒・0.5秒・1秒）、速度倍率（例 0.8・1.0・1.25）、区間内で異なるテンポを加えたペアを作る。別撮りペアも用意し、全身が見える条件と遮蔽条件を分ける。実演者の素材利用許諾を得て、動画形式、fps、解像度、端末・ブラウザーを記録する。
2. 開始、最大屈曲、終了などの対応点をフレーム単位で注釈する。別撮りは可能なら2名が独立に注釈し、差と合意方法を残す。速度変換したペアは既知の時間写像を基準にできる。
3. 通常、手動、AI開始、等時間、DTWを同ペアで比較する。基準時刻と予測時刻の絶対差の平均・中央値・95パーセンタイル、開始誤差、解析時間、姿勢検出不能による失敗率を記録する。再生開始時のズレはUIのタイミング、対応点の誤差は推定品質として別々に評価する。実行不能なケースを除外せず件数を報告する。
4. 比較の許容誤差は実験前に決める。例は30fpsで1フレーム約33ms。画面録画・ログと試行ごとの結果から、ブラウザーの時刻丸め、デコード、カメラ角度による誤差を考察する。

### Lighthouseによる品質評価（今回は計測なし）

ゲストの本番ビルドまたは同一コミットの公開プレビューを使う。Chrome DevToolsのLighthouseからNavigationモードでホーム、Learn、Practiceをモバイル・デスクトップそれぞれ測る。拡張機能、キャッシュ、端末、ブラウザー版、スロットリングを揃え、各条件を複数回実行して中央値とばらつきを残す。Performance・Accessibility・Best Practices・SEOのスコアと、LCP・CLS・TBT等を測定条件付きで記載する。動画を読み込んだ後のレスポンスやPWAの実機挙動は別途測る。READMEにある過去のスコアは今回の実験結果ではない。 [Chrome DevToolsのLighthouse](https://developer.chrome.com/docs/devtools/lighthouse/)

## 8. 考察の材料

| 観点 | レポートに使える材料 |
| --- | --- |
| 技術選定 | Next.jsで画面とサーバー処理の型・構成を近づける。Chakra UIで操作部品を再利用し、画面全体の組版はCSSで制御。Supabaseは外部認証・所有者制約・Storageの基盤。MediaPipeはブラウザー上で既存モデルを実行する利点があり、モデル取得と端末性能に依存する |
| UI/UXとページ構成 | HomeからPractice・Pause・Scienceなど利用目的別の入口を出し、Learnで調べてQuizで復習し、JournalとGrowthで記録を振り返る。共通ナビゲーション、現在位置、キーボードで使える操作、画面幅に応じた組版を組み合わせる |
| コンポーネント分割 | 動画の表示・編集・角度レポートと、数理処理・推論を分けると、動画UIを動かさずに角度・同期を単体検証できる。Providerは共有状態を扱い、各画面は固有の入力・表示を扱う |
| 旧bijyou-practiceとの差 | 旧版はFastAPIの辞書・クイズ・日記・TODOと共有DBを利用し、辞書内に動画差し替えと重ね比較があった。現行はLearnとクイズのデータを同梱し、練習比較をPracticeに配置。日記とTODOは端末保存が基本。OAuth、運動休憩・推薦、Science、Growth、Push等を追加。 [旧リポジトリ](https://github.com/Sherry-misato/bijyou-practice) |
| 採用した機能と見送った機能 | 採用した方式は端末での動画処理、手動同期への切替、説明可能な推薦、記事の人手確認、明示同意の同期。競技別の独立ルート、辞書内の動画差し替え、辞書内の比較、医学的推薦、自動公開、個人画面のオフラインキャッシュ、独自OAuthサーバーは現行の提供範囲外 |
| 発生した問題と修正 | 旧APIを呼ぶ辞書・クイズでは公開環境やAPI未起動時に取得できない問題があった。旧seedの原文・動画・問題を同梱し、サービス依存を除いた。動画では異なる長さの単純再生だと開始・終了を合わせづらいため、区間保存・時刻写像・再生前シークを組み合わせ、ブラウザー回帰テストで確認した |
| 残った問題と切り分け | 今回のSupabaseチェックは設定を読み込んだ後に疎通が確認できなかった。AuthやDBのどちらが原因かは出力から確定できない。次は到達性、対象プロジェクト、スキーマ適用・認証設定を順に確認する |
| AI活用のメリットと課題 | ソース調査、改修候補、テスト観点の整理を短時間で進められる。提案を採用する前にロックファイル、コード、実行ログに照合する。文献下書きは対象者・数値・限界を原著と照合してから公開する。確認していない機能や実験の成功を記述しない |
| 今後の改善 | Google認証・RLS・Pushを隔離環境と実機で確認する。姿勢推定・同期の誤差と失敗率を測る。許諾済みの用語・動画素材を追加する。必要に応じて競技別導線とアクセシビリティを評価する |

Overleafの本文ではこの資料を根拠に選定理由と設計判断を要約し、コード抜粋を `listings` 等で掲載する。Mermaid図はPDF/SVG等に変換して添付するか、LaTeXの図表として描き直せる。
