import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { createHash, timingSafeEqual } from "node:crypto";
import { decode, openStore, publish, published } from "./store.mjs";
import { draftPaper, fetchWhenDue, runCycle, startWorker } from "./worker.mjs";

const [command, id, file, reviewer] = process.argv.slice(2);

const digest = (value) => createHash("sha256").update(value).digest();
function json(res, status, data) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "X-Content-Type-Options": "nosniff", "Cache-Control": "no-store" })
    .end(JSON.stringify(data));
}

async function editRequest(db, req, res) {
  const secret = process.env.SCIENCE_ADMIN_SECRET;
  if (!secret || secret.length < 32 || !timingSafeEqual(digest(req.headers.authorization ?? ""), digest("Bearer " + secret))) {
    return json(res, 403, {});
  }
  const match = /^\/science\/admin(?:\/(\d{1,12}))?$/.exec(req.url);
  if (!match) return json(res, 404, {});
  const id = match[1];
  if (req.method === "GET") {
    if (!id) return json(res, 200, db.prepare("SELECT * FROM papers ORDER BY retrieved_at DESC,id DESC LIMIT 25").all().map(decode));
    const record = decode(db.prepare("SELECT * FROM papers WHERE id = ?").get(id));
    return json(res, record ? 200 : 404, record);
  }
  if (!id || req.method !== "POST") return json(res, 405, {});
  try {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > 64_000) return json(res, 413, {});
      chunks.push(chunk);
    }
    const { action, content, reviewer } = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    const exists = db.prepare("SELECT 1 FROM papers WHERE id = ?").get(id);
    if (!exists) return json(res, 404, {});
    if (action === "publish") {
      publish(db, id, content, reviewer);
    } else if (action === "draft") {
      if (!content || typeof content !== "object" || Array.isArray(content)) return json(res, 400, {});
      db.prepare("UPDATE papers SET draft = ?, draft_claimed_at = 0 WHERE id = ?").run(JSON.stringify(content), id);
    } else if (action === "delete") {
      db.prepare("UPDATE papers SET draft = NULL, article = NULL, reviewed_at = NULL, reviewer = NULL, draft_claimed_at = ? WHERE id = ?")
        .run(Number.MAX_SAFE_INTEGER, id);
    } else if (action === "unpublish") {
      db.prepare("UPDATE papers SET draft = coalesce(draft, article), article = NULL, reviewed_at = NULL, reviewer = NULL WHERE id = ?").run(id);
    } else return json(res, 400, {});
    return json(res, 200, { ok: true });
  } catch { return json(res, 400, {}); }
}

async function main() {
  if (!["serve", "worker", "tick", "fetch", "list", "show", "draft", "publish"].includes(command)) {
    console.log("node science/index.mjs serve | worker | tick | fetch | list | show PMID | draft PMID | publish PMID FILE REVIEWER");
    process.exitCode = 1;
    return;
  }
  if (["serve", "worker", "tick", "fetch", "draft"].includes(command) &&
      (command !== "serve" || process.env.SCIENCE_RUN_WORKER === "1") && !process.env.NCBI_EMAIL) {
    throw new Error("NCBI_EMAIL をサーバーで設定してください");
  }
  const db = openStore();
  if (command === "serve") {
    const server = createServer((req, res) => {
      if (req.url?.startsWith("/science/admin")) {
        void editRequest(db, req, res).catch(() => json(res, 503, {}));
        return;
      }
      if (req.method !== "GET" || req.url !== "/science/articles") {
        res.writeHead(404).end();
        return;
      }
      try {
        const body = JSON.stringify(published(db));
        res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "X-Content-Type-Options": "nosniff" }).end(body);
      } catch {
        res.writeHead(503).end();
      }
    });
    const port = Number(process.env.SCIENCE_PORT || 8011);
    server.listen(port, process.env.SCIENCE_HOST || "127.0.0.1", () => {
      console.log("Science API port " + port);
      if (process.env.SCIENCE_RUN_WORKER === "1") startWorker(db);
    });
    return;
  }
  if (command === "worker") {
    startWorker(db);
    return;
  }
  try {
    if (command === "tick") {
      if (!await runCycle(db)) process.exitCode = 1;
      return;
    }
    if (command === "fetch") {
      if (!await fetchWhenDue(db, true)) throw new Error("別プロセスが取得中です");
      return;
    }
    if (command === "list") {
      const records = db.prepare(`
        SELECT id, retrieved_at, json_extract(metadata, '$.paperTitle') AS title,
          CASE WHEN article IS NOT NULL THEN 'published' WHEN draft IS NOT NULL THEN 'draft' ELSE 'candidate' END AS status
        FROM papers ORDER BY retrieved_at DESC, id DESC
      `).all();
      console.log(JSON.stringify(records.map(({ retrieved_at, ...rest }) => ({
        ...rest, retrievedAt: new Date(retrieved_at).toISOString(),
      })), null, 2));
      return;
    }
    if (!/^\d+$/.test(id ?? "")) throw new Error("数字のPMIDを指定してください");
    if (command === "show") {
      const record = decode(db.prepare("SELECT * FROM papers WHERE id = ?").get(id));
      if (!record) throw new Error("PMIDが編集候補にありません");
      console.log(JSON.stringify(record, null, 2));
    } else if (command === "draft") {
      if (!await draftPaper(db, id, true)) throw new Error("候補が存在しないか、処理中・下書き済み・公開済みです");
      console.log("AI下書きを保存しました。公開には編集者の確認が必要です。");
    } else {
      if (!file) throw new Error("確認済みの記事JSONのパスを指定してください");
      const data = JSON.parse(readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
      const article = publish(db, id, data, reviewer);
      console.log("公開済み PMID " + article.id);
    }
  } finally {
    db.close();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
