import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { lessons } from "../../pause/pause-data";
import { articleUpdate, categories, initialScienceArticles } from "../articles";
import { FavoriteButton } from "../favorites";
import ReadingHistory from "../ReadingHistory";
import { publishedArticles } from "../published";

export const revalidate = 300;

export function generateStaticParams() {
  return initialScienceArticles().map(({ id }) => ({ id }));
}

const findArticle = cache(async (id: string) => (await publishedArticles()).find((article) => article.id === id));

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const article = await findArticle((await params).id);
  if (!article) notFound();
  return { title: article.title, description: article.summary };
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const article = await findArticle((await params).id);
  if (!article) notFound();
  const update = articleUpdate(article);

  const review = { reviewed: "査読あり", not_reviewed: "査読なし", unverified: "査読状況未確認" };
  return (
    <article className="content-shell science-page science-detail">
      <Link href="/science" className="text-link">Science &amp; Wellness 記事一覧</Link>
      <header>
        <p className="science-kicker">{categories[article.category]}</p>
        <h1>{article.title}</h1>
        <p className="science-intro">{article.summary}</p>
        <div className="science-detail-actions">
          <p>掲載 <time dateTime={article.publishedOn}>{article.publishedOn}</time> ／ 最終更新 <time dateTime={update.dateTime}>{update.label}</time></p>
          <FavoriteButton id={article.id} />
        </div>
      </header>
      <section className="science-citation" aria-labelledby="paper-title">
        <h2 id="paper-title">原著論文</h2>
        <p lang="en"><strong>{article.paperTitle}</strong></p>
        <p>{article.authors.join(", ")}</p>
        <p>{article.journal} · {article.paperDate ? <time dateTime={article.paperDate}>{article.paperDate}</time> : "発表日未確認"} · {review[article.peerReview]}</p>
        <div className="science-citation-links">
          {article.doi && <a href={"https://doi.org/" + article.doi} className="text-link">DOI {article.doi}</a>}
          <a href={"https://pubmed.ncbi.nlm.nih.gov/" + article.id + "/"} className="text-link">PubMed · PMID {article.id}</a>
          {article.originalUrl && <a href={article.originalUrl} className="text-link">原著論文を開く</a>}
        </div>
      </section>
      <div className="science-prose">
        {[
          ["研究背景", article.background], ["研究目的", article.purpose], ["研究方法", article.methods],
          ["対象者数・条件", article.participants], ["主要な研究結果", article.results],
        ].map(([label, content]) => <section key={label}><h2>{label}</h2><p>{content}</p></section>)}
        <section><h2>研究の数値</h2>{article.numbers.length ? <ul>{article.numbers.map((number) => <li key={number}>{number}</li>)}</ul> : <p>原典から確認できた数値はありません。</p>}</section>
        <section><h2>研究の限界</h2><p>{article.limitations}</p></section>
        <section><h2>日常生活への応用</h2><p>{article.application}</p></section>
        <p className="science-kicker">この記事は研究を紹介するもので、医療上の診断や治療を目的としていません。</p>
      </div>
      <ReadingHistory id={article.id} />
      {article.pause.length > 0 && <section className="science-pause">
        <h2>関連する bijoux Pause</h2>
        <p>研究で行われた介入とは別に、作業の合間に試せるメニューです。</p>
        <ul>{article.pause.map((category) => (
          <li key={category}><Link className="text-link" href={"/pause?menu=" + category + "#pause-menu"}>{lessons[category].title}</Link></li>
        ))}</ul>
      </section>}
    </article>
  );
}
