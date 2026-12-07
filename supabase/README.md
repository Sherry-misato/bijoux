# bijoux Account の設定

`frontend` で `npm run check:supabase` を実行すると、DNS、Authの応答とプロバイダー設定、公開キーでのData APIの状態を読み取り専用で確認できます。URL・キーの値は表示しません。 `profiles` 等に `missing from API schema` と出る場合は、SQLの適用先と `.env.local` の接続先、公開対象スキーマを照合してください。個人テーブルには `access denied to guests`、公開ポーズカタログには `public read available` を期待します。実アカウントのOAuth、メール配信、RLSは別試験です。

## Supabase

1. Supabase Dashboardで対象プロジェクトを開き、**SQL Editor → New query** を選びます。`migrations/202612030001_bijoux_accounts.sql` の全文を貼り付けて **Run** を押します。**Table Editor** の `public` スキーマに `profiles`、`practice_sessions`、`pause_sessions` などが作成され、**Storage** に非公開の `bijoux-private` があることを確認します。既存の同名テーブルがある環境は、適用前に構造を照合してください。検証用DBでは `tests/account_rls.sql` も実行できます。テスト用データは最後にロールバックします。
2. `frontend/.env.example` を `frontend/.env.local` にコピーし、プロジェクトURLと公開用キーを設定します。アカウント削除を提供する場合だけ `SUPABASE_SERVICE_ROLE_KEY` にサーバー専用の service_role キーを設定します。公開キー以外を `NEXT_PUBLIC_` で公開しないでください。
3. AuthのURL設定で `Site URL` を実際のbijouxのURLに設定します。Redirect URLsに `http://localhost:3000/auth/callback`、同じURLに `?flow=recovery` を付けたもの、および公開ドメインの対応する2件を登録します。
4. AuthのEmailプロバイダーを有効にして、メール確認を有効にします。認証メールの配信には運用用SMTPを設定します。標準のPKCEリンクを使用する場合は上記のcallback URLへ戻します。別端末でも開けるメールにする場合は、メールのテンプレートを次のURLに変更します。開発用と本番用はそれぞれの `Site URL` を使ってください。

   - 登録確認 `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email`
   - 再設定 `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery`

5. Google Cloud Consoleで同意画面を設定し、OAuthクライアント（ウェブアプリケーション）を作ります。承認済みリダイレクトURIに、SupabaseのGoogleプロバイダー設定に表示される `https://<project-ref>.supabase.co/auth/v1/callback` を登録します。bijouxのオリジンを承認済みJavaScriptオリジンに追加し、クライアントIDとシークレットはSupabaseのGoogleプロバイダー設定に入力します。Googleのテスト公開中は対象アカウントをテストユーザーに追加します。
6. Googleの設定完了後は `NEXT_PUBLIC_BIJOUX_GOOGLE_ENABLED=1` を設定してNext.jsを再起動します。別々のブラウザープロファイルでメール登録・確認、Googleログイン、再設定をチェックします。それぞれに異なる日記・練習・動画を保存し、他方から閲覧・編集・削除できないことを確認してください。

公式資料は [Supabase SSR](https://supabase.com/docs/guides/auth/server-side/creating-a-client)、[Googleログイン](https://supabase.com/docs/guides/auth/social-login/auth-google)、[メールテンプレート](https://supabase.com/docs/guides/auth/auth-email-templates) です。

## 保存先と移行

- ゲストの保存キーと動画IDは維持します。ログイン後は同じブラウザーでもアカウントごとに保存領域を分けます。各端末の `/settings/privacy` で同期を選択してください。健康記録を送信する同意と動画のアップロード操作は別です。休憩の通知予定とブラウザー通知許可は端末ごとの設定です。
- 同意してゲスト記録をコピーすると、同じIDのアカウント記録を上書きせずに追加します。ゲストの元データは残ります。端末間で同じ記録を同時に編集した場合は、先に保存されたクラウドの版を勝手に上書きせず、未同期の端末データを保持して同期競合を表示します。必要に応じてJSONへ出力し、内容を確認して新しい記録として登録してください。
- 姿勢分析は `practice_sessions`、疲労感・集中力・気分は `pause_sessions` の各記録に含めます。Science記事本体は既存のScience SQLite配信を使い、個人の保存・閲覧だけをSupabaseに保存します。旧ホームの週次メモとTODOは端末内に保存します。
- 旧FastAPIの日記とTODOは所有者を区別できない共有データです。既存PostgreSQLデータは変更しません。運用者が `LEGACY_DATA_OPERATOR_TOKEN` をバックエンドに設定すると、Bearer認証で旧APIからデータを取得できます。本人分だけを切り分け、日記APIの配列（`id`、`date`、`content`、`created_at`）を本人が設定画面から取り込めます。共有DB全体を個人アカウントへ取り込まないでください。
- パ辞書の公開お手本動画は運用者だけが旧APIで更新できます。パ辞書で自分の動画を比較する機能は端末内で利用できます。
- 動画は非公開バケットへ明示的にアップロードし、閲覧には5分間有効な署名付きURLを使います。1ファイル50MBまでのMP4、WebM、MOVに対応します。アカウント削除ではStorage APIで動画を除去してからAuthユーザーを削除し、外部キーで記録を連動削除します。他端末に残るキャッシュやゲスト記録は各ブラウザーで管理してください。

## Pauseの個別化推薦

初回のマイグレーションに続けて `migrations/202612030002_pause_personalization.sql` を適用すると、本人だけが閲覧できる `user_preferences` と `recommendations` を同期できます。推薦はSQLを適用する前も端末内で利用できます。アカウントのクラウド同期とPauseの健康同期の両方を選択した場合だけ、推薦設定・履歴と満足度を同期します。任意の推薦フォーム入力を単独で保存することはありません。利用者が実施を記録した場合は運動前後の自己評価が `pause_sessions` に残ります。

運動カタログと重みはそれぞれ `frontend/app/pause/recommendation-catalog.ts` と `recommendation-config.ts` にあります。重みや判定を変更した場合はアルゴリズムのバージョンを更新します。
