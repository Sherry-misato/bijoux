import { DatabaseSync } from "node:sqlite";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { validateEditorial } from "./sources.mjs";

const initialArticles = JSON.parse(
  readFileSync(new URL("../../frontend/app/science/articles.json", import.meta.url), "utf8"),
);
const initialIds = new Set(initialArticles.map(({ id }) => id));
const initialDois = new Set(initialArticles.map(({ doi }) => doi?.toLowerCase()).filter(Boolean));

export function openStore() {
  const fallback = fileURLToPath(new URL("../.science-data/journal.sqlite", import.meta.url));
  const path = resolve(process.env.SCIENCE_DB_PATH || fallback);
  mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA busy_timeout = 5000;
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS papers (
      id TEXT PRIMARY KEY,
      doi TEXT UNIQUE,
      retrieved_at INTEGER NOT NULL,
      metadata TEXT NOT NULL,
      draft TEXT,
      draft_claimed_at INTEGER NOT NULL DEFAULT 0,
      article TEXT,
      reviewed_at INTEGER,
      reviewer TEXT
    );
    CREATE TABLE IF NOT EXISTS job (id INTEGER PRIMARY KEY CHECK (id = 1), claimed_until INTEGER NOT NULL, next_at INTEGER NOT NULL);
    INSERT OR IGNORE INTO job VALUES (1, 0, 0);
  `);
  if ((process.env.SCIENCE_ADMIN_SECRET?.length ?? 0) >= 32) {
    const seed = db.prepare(`INSERT OR IGNORE INTO papers
      (id, doi, retrieved_at, metadata, article, reviewed_at)
      VALUES (?, ?, ?, ?, ?, ?)`);
    for (const article of initialArticles) {
      const time = Date.parse(article.updatedOn ?? article.publishedOn);
      const { id, doi, paperTitle, authors, journal, paperDate } = article;
      seed.run(id, doi ?? null, time, JSON.stringify({ id, doi, paperTitle, authors, journal, paperDate }), JSON.stringify(article), time);
    }
  }
  return db;
}

export function storeCandidates(db, candidates, now = Date.now()) {
  const insert = db.prepare("INSERT OR IGNORE INTO papers (id, doi, retrieved_at, metadata) VALUES (?, ?, ?, ?)");
  db.exec("BEGIN IMMEDIATE");
  try {
    let added = 0;
    for (const candidate of candidates) {
      const doi = candidate.doi?.trim().toLowerCase() || null;
      if (initialIds.has(candidate.id) || initialDois.has(doi)) continue;
      added += Number(insert.run(candidate.id, doi, now, JSON.stringify({ ...candidate, doi })).changes);
    }
    db.exec("COMMIT");
    return added;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function decode(row) {
  if (!row) return null;
  return {
    paper: JSON.parse(row.metadata),
    retrievedAt: new Date(row.retrieved_at).toISOString(),
    draft: row.draft ? JSON.parse(row.draft) : null,
    article: row.article ? JSON.parse(row.article) : null,
    reviewedAt: row.reviewed_at ? new Date(row.reviewed_at).toISOString() : null,
    reviewer: row.reviewer,
  };
}

function japanDate(now) {
  const time = new Date(now + 9 * 60 * 60 * 1000);
  return time.toISOString().slice(0, 10);
}

export function publish(db, id, reviewed, reviewer, now = Date.now()) {
  const content = validateEditorial(reviewed);
  if (!reviewer?.trim() || reviewer.length > 120) throw new Error("確認担当者を指定してください");
  if (!["reviewed", "not_reviewed", "unverified"].includes(reviewed.peerReview)) throw new Error("査読状況を指定してください");
  let originalUrl = null;
  if (reviewed.originalUrl) {
    const link = new URL(reviewed.originalUrl);
    if (link.protocol !== "https:" || link.username || link.password) throw new Error("原著リンクにはHTTPS URLを指定してください");
    originalUrl = link.href;
  }
  db.exec("BEGIN IMMEDIATE");
  try {
    const record = decode(db.prepare("SELECT * FROM papers WHERE id = ?").get(id));
    if (!record) throw new Error("PMIDが編集候補にありません");
    const { paper } = record;
    // Source metadata comes only from PubMed, even if the review file has similarly named fields.
    const article = {
      ...content, id, paperTitle: paper.paperTitle, authors: paper.authors,
      journal: paper.journal, paperDate: paper.paperDate, doi: paper.doi,
      originalUrl: originalUrl ?? (paper.doi ? "https://doi.org/" + paper.doi : null),
      peerReview: reviewed.peerReview, featured: reviewed.featured === true,
      publishedOn: record.article?.publishedOn ?? japanDate(now), updatedOn: japanDate(now),
      updatedAt: new Date(now).toISOString(),
    };
    db.prepare("UPDATE papers SET article = ?, draft = NULL, draft_claimed_at = 0, reviewed_at = ?, reviewer = ? WHERE id = ?")
      .run(JSON.stringify(article), now, reviewer.trim(), id);
    db.exec("COMMIT");
    return article;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function published(db) {
  return db.prepare("SELECT article, reviewed_at FROM papers WHERE article IS NOT NULL AND reviewed_at IS NOT NULL")
    .all().map((row) => ({ ...JSON.parse(row.article), updatedAt: new Date(row.reviewed_at).toISOString() }));
}
