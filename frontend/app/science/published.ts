import { Article, initialScienceArticles, newestFirst } from "./articles";

export async function publishedArticles(): Promise<Article[]> {
  const base = process.env.SCIENCE_API_URL;
  const managed = Boolean(base && (process.env.SCIENCE_ADMIN_SECRET?.length ?? 0) >= 32);
  const fallback = managed ? [] : initialScienceArticles();
  if (!base) return fallback;
  try {
    const response = await fetch(new URL("/science/articles", base), {
      ...(managed ? { cache: "no-store" } : { next: { revalidate: 300 } }),
      signal: AbortSignal.timeout(3500),
    });
    if (!response.ok) return fallback;
    const approved: Article[] = await response.json();
    if (!Array.isArray(approved)) return fallback;
    const byId = new Map(fallback.map((article) => [article.id, article]));
    const idsByDoi = new Map(fallback.filter((article) => article.doi).map((article) => [article.doi!.toLowerCase(), article.id]));
    for (const article of approved) {
      const doi = article.doi?.toLowerCase();
      const existingId = doi && idsByDoi.get(doi);
      if (existingId && existingId !== article.id) continue;
      byId.set(article.id, article);
      if (doi) idsByDoi.set(doi, article.id);
    }
    return [...byId.values()].sort(newestFirst);
  } catch {
    return fallback;
  }
}
