import { fetchCandidates, generateDraft } from "./sources.mjs";
import { storeCandidates } from "./store.mjs";

const minute = 60_000;
const day = 24 * 60 * minute;

export async function fetchWhenDue(db, force = false) {
  const now = Date.now();
  let lease = now + 10 * minute;
  const claim = db.prepare("UPDATE job SET claimed_until = ? WHERE id = 1 AND claimed_until <= ? AND (next_at <= ? OR ?)")
    .run(lease, now, now, Number(force));
  if (!claim.changes) return false;
  let delay = day;
  try {
    const renew = db.prepare("UPDATE job SET claimed_until = ? WHERE id = 1 AND claimed_until = ? AND claimed_until > ?");
    const heartbeat = () => {
      const current = Date.now();
      const nextLease = current + 10 * minute;
      if (!renew.run(nextLease, lease, current).changes) throw new Error("PubMed取得の実行権が失効しました");
      lease = nextLease;
    };
    const candidates = await fetchCandidates(heartbeat);
    heartbeat();
    const added = storeCandidates(db, candidates);
    console.log("PubMed: " + candidates.length + " 件取得、" + added + " 件追加。");
    return true;
  } catch (error) {
    delay = 15 * minute;
    throw error;
  } finally {
    db.prepare("UPDATE job SET claimed_until = 0, next_at = ? WHERE id = 1 AND claimed_until = ?")
      .run(Date.now() + delay, lease);
  }
}

export async function draftPaper(db, id, force = false) {
  const now = Date.now();
  const result = db.prepare(`
    UPDATE papers SET draft_claimed_at = ?
    WHERE id = ? AND article IS NULL AND draft IS NULL
      AND (draft_claimed_at <= ? OR (? AND draft_claimed_at <= ?))
  `).run(now, id, now - 60 * minute, Number(force), now - 5 * minute);
  if (!result.changes) return false;
  const row = db.prepare("SELECT metadata FROM papers WHERE id = ?").get(id);
  const draft = await generateDraft(JSON.parse(row.metadata));
  const saved = db.prepare("UPDATE papers SET draft = ? WHERE id = ? AND article IS NULL AND draft_claimed_at = ?")
    .run(JSON.stringify(draft), id, now);
  return Boolean(saved.changes);
}

export async function runCycle(db) {
  let fetchFailed = false;
  try {
    await fetchWhenDue(db);
  } catch (error) {
    fetchFailed = true;
    console.error("PubMed取得失敗。15分後以降に再試行します。", error.message);
  }
  if (!process.env.OPENAI_API_KEY) return !fetchFailed;
  const waiting = db.prepare(`
    SELECT id FROM papers WHERE article IS NULL AND draft IS NULL AND draft_claimed_at <= ?
    ORDER BY draft_claimed_at ASC, retrieved_at ASC, id ASC LIMIT 3
  `).all(Date.now() - 60 * minute);
  for (const { id } of waiting) {
    try {
      await draftPaper(db, id);
    } catch (error) {
      console.error("AI下書き失敗 PMID " + id + "。", error.message);
    }
  }
  return !fetchFailed;
}

export function startWorker(db) {
  const tick = async () => {
    try {
      await runCycle(db);
    } catch (error) {
      console.error("Science処理失敗。", error.message);
    } finally {
      setTimeout(tick, 5 * minute);
    }
  };
  void tick();
}
