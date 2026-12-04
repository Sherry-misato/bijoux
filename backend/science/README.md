# bijoux Journal — Science & Wellness の運用

初期記事4件はフロントエンドに同梱しています。追加記事の取得・編集・配信には、既存のFastAPIと並行して動くScienceサービスを使用します。

## ローカルで起動

Node.js 22.13以降が必要です。追加のnpm依存関係はありません。

1. bijouxのルートから `node backend/science/index.mjs serve` を実行すると、公開済み記事だけを返すAPIが `127.0.0.1:8011` で起動します。
2. `frontend/.env.local` に `SCIENCE_API_URL=http://127.0.0.1:8011` を設定し、Next.jsを起動または再起動します。公開データの再検証間隔は5分です。
3. 日次取得を有効にするには、Scienceサービスのサーバー環境に `NCBI_EMAIL`（運用者の連絡先）と `SCIENCE_RUN_WORKER=1` を設定して `serve` を起動します。取得専用プロセスとして `node backend/science/index.mjs worker` を起動することもできます。

| サーバー側設定 | 用途 |
|---|---|
| `NCBI_EMAIL` | NCBIへの運用連絡先。取得時に必須 |
| `NCBI_API_KEY` | NCBI APIキー。任意 |
| `OPENAI_API_KEY` | AI下書き生成に必要。未設定なら論文情報の取得のみ |
| `OPENAI_MODEL` | 構造化出力が利用できるモデル。初期値は `gpt-4o-mini` |
| `SCIENCE_RUN_WORKER` | `1` で配信プロセスに取得処理を併設 |
| `SCIENCE_DB_PATH` | SQLiteファイルのパス。初期値は `backend/.science-data/journal.sqlite` |
| `SCIENCE_HOST` / `SCIENCE_PORT` | 公開済み記事APIの待受。初期値は `127.0.0.1:8011` |

対応するNode.jsでは `node --env-file=backend/.env.science backend/science/index.mjs serve` の形式でも起動できます。資格情報を含むファイルをGitへ追加しないでください。AIの入力はPubMedの書誌と要旨です。利用者の練習・日記データは扱いません。

## 自動取得

### Windowsのタスク スケジューラ

`backend/science/env.example` を `backend/.env.science` にコピーし、`NCBI_EMAIL` に運用者の連絡先を設定します。bijouxのルートから以下を実行します。`-WhatIf` は登録のプレビューです。タスクは現在のWindowsユーザーのサインイン中に動作します。

```powershell
node --env-file=backend/.env.science backend/science/index.mjs tick
.\backend\science\register-windows-task.ps1 -WhatIf
.\backend\science\register-windows-task.ps1
```

`tick` は1回だけ取得期限を確認して終了します。タスクは15分ごとに起動します。PubMed取得は成功から24時間後に再開し、失敗した場合は15分後以降に再試行します。タスクには設定ファイルのパスを渡し、キーの値は `backend/.env.science` から読み込みます。同じファイルで配信APIを起動すると同じSQLiteを使用できます。Windows以外の常時稼働環境では、前述の `worker` または `SCIENCE_RUN_WORKER=1` 付きの `serve` を使います。

検索対象には、運動・座位行動と認知機能、疲労、睡眠、腸内細菌、健康的な加齢、アルツハイマー病の組み合わせ、およびヨガ・バレエ・ダンスを含めます。

常駐プロセスの起動時に取得期限を確認し、成功後は24時間後に次の取得を予定します。PubMedの直近7日間の登録分を検索し、発表日順に候補を取得し、書誌情報を100件ずつ照会します。PubMedの検索上限（10,000件）を超える場合や検索結果が欠けている場合は、部分取得を成功として記録せず再試行を予約します。初期記事や取得済み候補とPMIDまたはDOIが重複する候補は追加せず、初回取得時刻をUTCで記録します。ネットワーク障害、レート制限、一部の一時的なHTTPエラーは最大3回試行し、取得処理全体が失敗した場合は15分後以降に再試行します。キーを設定した場合のAI処理は5分ごとの巡回につき最大3件で、AI生成は別途API利用料が発生します。

## 編集者による公開

同じDBにアクセスできるサーバー上のCLIで管理できます。bijouxの管理画面から編集する場合は、サーバー間専用の認証情報を設定してください。公開記事APIは読み取り専用です。[運営管理の設定](../../supabase/OPERATIONS.md)

```text
node backend/science/index.mjs fetch
node backend/science/index.mjs list
node backend/science/index.mjs draft PMID
node backend/science/index.mjs show PMID
node backend/science/index.mjs publish PMID review.json "確認担当者名"
```

`show` の `draft` をレビュー用JSONに写し、原著の対象者、数値と単位、限界、査読状況を照合して修正してください。本文と研究結果を転載せず、日本語で要点を記述します。公開JSONには以下の項目を含めます。

- `title`, `summary`, `category`, `background`, `purpose`, `methods`, `participants`, `results`, `numbers`（文字列配列）, `limitations`, `application`, `pause`（メニューID配列）
- `peerReview` は `reviewed`、`not_reviewed`、`unverified` のいずれか。PubMedへの収載は査読の有無を保証しません。
- 確認済みの原著URLがあれば `originalUrl`（HTTPS）、注目記事にする場合は `featured: true` を追加できます。

`publish` は確認担当者名と確認時刻を記録します。初回掲載日と編集時の更新日は日本時間で自動記録します。公開済みの記事を修正する場合も同じコマンドを使用します。キーの設定や取得作業だけで公開されることはありません。

本番では永続ディスクを割り当て、ワーカーが停止した場合に再起動する設定を使用してください。配信APIとワーカーを分ける場合は同じホスト上の同じ永続DBを使用し、Next.jsサーバーから配信APIへ接続できるようにします。Vercelのリクエスト処理だけでは常駐ワーカーは動きません。

参考資料は [NCBI E-utilities](https://www.ncbi.nlm.nih.gov/sites/books/NBK25499/) と [OpenAI Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs) です。
