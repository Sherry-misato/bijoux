import type { Metadata } from "next";
import Link from "next/link";
import ArticleIndex from "./ArticleIndex";
import { latestUpdate } from "./articles";
import { publishedArticles } from "./published";

export const metadata: Metadata = { title: "Science & Wellness" };
export const revalidate = 300;

export default async function Page() {
  const articles = await publishedArticles();
  const latest = latestUpdate(articles);
  return (
    <div className="content-shell science-page">
      <header className="science-masthead">
        <div><p>bijoux Journal</p><h1>Science &amp; Wellness</h1></div>
        {latest && <span className="science-kicker">最終更新 <time dateTime={latest.dateTime}>{latest.label}</time></span>}
      </header>
      <p className="science-intro">運動と休息にまつわる研究を、日々の仕事や学習に引き寄せて読む。</p>
      <Link className="section-link" href="/science/bookmarks">保存した論文と閲覧履歴</Link>
      <ArticleIndex articles={articles} />
    </div>
  );
}
