# bijoux Pause バックグラウンド通知

Supabase CronからNext.jsのNode.jsルートをHTTPSで呼び出します。CronとHTTP送信にpg_cron、pg_net、Vaultが使えるSupabaseプロジェクトが必要です。Vercel Cronの頻度には依存しません。契約中のプランや本番での拡張機能の有効状態はDashboardで確認してください。

## 設定

1. 既存のbijoux Account用SQLを適用済みの検証環境で、`migrations/202612030003_pause_web_push.sql` を実行します。既存のテーブルは使用を続けます。
2. `frontend` で `npx web-push generate-vapid-keys` を手元で実行し、鍵を保管します。サーバー環境に次の変数を設定してNext.jsを再起動します。VAPID鍵を変更した場合は端末の再登録が必要です。

   | 変数 | 設定内容 |
   |---|---|
   | `WEB_PUSH_PUBLIC_KEY` | ブラウザーの登録に渡すVAPID公開鍵 |
   | `WEB_PUSH_PRIVATE_KEY` | VAPID秘密鍵 |
   | `WEB_PUSH_SUBJECT` | 運用者への連絡先。 `mailto:` または `https://` で始まる値 |
   | `WEB_PUSH_CRON_SECRET` | Cron専用のランダムな32文字以上のトークン |
   | `SUPABASE_SERVICE_ROLE_KEY` | 通知データとキューを操作する既存のサーバー専用キー |

3. Supabase Dashboardの **Integrations → Cron** を開き、Cronを有効にします。**Database → Extensions** で `pg_net` が有効か確認します。
4. **Vault** に `bijoux_web_push_url` と `bijoux_web_push_cron_secret` を作成します。URLには公開HTTPSのbijouxに `/api/notifications/dispatch` を付けたURL、トークンにはNext.jsと同じ値を設定します。トークンをSQLファイルや公開環境変数に書かないでください。
5. **SQL Editor → New query** で `cron/pause_web_push.sql` を実行します。**Cron Jobs** で `bijoux-pause-web-push` が毎分実行されていることを確認します。HTTPの確認にはSQL Editorで `select id, status_code, timed_out from net._http_response order by id desc limit 10;` を使用できます。呼び出しがNext.jsに届くと、アプリの通知設定ページに定期処理の起動確認が表示されます。
6. bijouxにログインし、`/settings/notifications` で端末を登録してテスト通知を送ります。実際に通知を受け取ったことを端末で確認したうえで定期通知を有効にします。iPhone・iPadはiOS・iPadOS 16.4以降でホーム画面に追加したbijouxから許可します。

## 配信と記録

- 端末ごとの送信履歴は `notification_jobs` が兼ねています。配信サービスの受付結果とOS上での表示は別です。履歴は配信処理が稼働している場合に30日で削除されます。
- 通知時間帯は同日内の開始・終了時刻で設定します。予定時刻は選択したタイムゾーンで計算します。
- 1巡回で最大12件を処理し、同時送信は4件、1アカウントの登録端末は8台までです。予定から90秒を超えた定期通知は積み直さず、次の予定に進みます。既に積まれた通知も期限を過ぎると送信されません。利用者数が増える場合は、配信上限と消化時間、期限切れ件数を監視します。
- 同時実行ではDBロックと予定の一意制約で重複を抑えます。明示された429・503だけを期限内で再試行し、送信結果が不明なタイムアウトは再送しません。通知ゲートウェイが404・410を返した端末は解除されます。
- 通知本文は共通の案内です。個別の推薦はPauseを開いた後に、その端末で利用できる設定に基づき表示します。通知アクションの対応差に備え、通知本文を開いてもPause内で延期・スキップができます。
- bijouxの設定画面からログアウトすると、その端末の登録を解除します。別の登録端末の通知は継続します。ブラウザーのセッション期限切れやタブを閉じる操作では登録を解除しないため、停止したい場合は端末一覧から解除するか定期通知を無効にします。
- PWAはオフライン案内とアイコンだけをキャッシュします。ログイン済みの画面や個人データのレスポンスは保存しません。

参考 [Supabase Cron](https://supabase.com/docs/guides/cron) · [HTTPでの定期実行](https://supabase.com/docs/guides/functions/schedule-functions) · [iOS・iPadOSのWeb Push](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)
