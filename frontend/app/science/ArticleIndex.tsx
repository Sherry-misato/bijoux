"use client";

import Link from "next/link";
import { useState } from "react";
import { Article, categories, comparePaperDate, newestFirst } from "./articles";
import { useFavorites } from "./favorites";

function normalize(value: string) {
  return value.normalize("NFKC").toLowerCase();
}

export default function ArticleIndex({ articles }: { articles: Article[] }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [sort, setSort] = useState("paper-new");
  const [savedOnly, setSavedOnly] = useState(false);
  const { ids, error, toggle } = useFavorites();
  const words = normalize(query).trim().split(/\s+/).filter(Boolean);
  const matches = articles.filter((article) => {
    if (category && article.category !== category) return false;
    if (savedOnly && !ids.includes(article.id)) return false;
    const content = normalize([
      article.title, article.paperTitle, article.summary, article.journal, ...article.authors,
      categories[article.category], article.background, article.purpose, article.methods,
      article.participants, article.results, ...article.numbers, article.limitations,
      article.application, article.id, article.doi ?? "",
    ].join(" "));
    return words.every((word) => content.includes(word));
  }).sort((a, b) => {
    if (sort === "article-new") return newestFirst(a, b);
    if (sort === "article-old") return newestFirst(b, a);
    return comparePaperDate(a, b, sort === "paper-old");
  });

  return (
    <>
      <div className="science-filters">
        <label>キーワード<input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="例：休憩、睡眠、micro-breaks" /></label>
        <label>カテゴリー<select value={category} onChange={(event) => setCategory(event.target.value)}>
          <option value="">すべて</option>
          {Object.entries(categories).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
        <label>並び順<select value={sort} onChange={(event) => setSort(event.target.value)}>
          <option value="paper-new">論文発表日が新しい順</option>
          <option value="paper-old">論文発表日が古い順</option>
          <option value="article-new">記事公開日が新しい順</option>
          <option value="article-old">記事公開日が古い順</option>
        </select></label>
        <label className="science-saved"><input type="checkbox" checked={savedOnly} onChange={(event) => setSavedOnly(event.target.checked)} />お気に入りのみ</label>
      </div>
      <p className="science-count" role="status">{matches.length} 件</p>
      {error && <p role="alert">このブラウザーでお気に入りを保存できません。</p>}
      {matches.length === 0 ? <p>条件に一致する記事がありません。</p> : (
        <ul className="science-index-list">
          {matches.map((article) => (
            <li key={article.id}>
              <article>
                <p className="science-kicker">{categories[article.category]} · 論文発表 {article.paperDate
                  ? <time dateTime={article.paperDate}>{article.paperDate}</time> : "日付未確認"}</p>
                <h2><Link href={"/science/" + article.id}>{article.title}</Link></h2>
                <p>{article.summary}</p>
              </article>
              <button type="button" className="text-link" aria-label={article.title + (ids.includes(article.id) ? "をお気に入りから外す" : "をお気に入りに保存")}
                aria-pressed={ids.includes(article.id)} onClick={() => toggle(article.id)}>
                {ids.includes(article.id) ? "保存済み" : "保存"}
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
