import Link from "next/link";
import { Article, categories } from "./articles";

export default function ScienceSection({ articles }: { articles: Article[] }) {
  const featured = articles.find((article) => article.featured) ?? articles[0];
  if (!featured) return null;
  const recent = articles.filter(({ id }) => id !== featured.id).slice(0, 3);

  return (
    <section className="science-section" aria-labelledby="science-home-title">
      <div className="science-masthead">
        <div><p>bijoux Journal</p><h2 id="science-home-title">Science &amp; Wellness</h2></div>
        <Link className="text-link" href="/science">記事一覧</Link>
      </div>
      <div className="science-editorial">
        <article className="science-feature">
          <p className="science-kicker">注目記事 <span>{categories[featured.category]}</span></p>
          <h3><Link href={"/science/" + featured.id}>{featured.title}</Link></h3>
          <p>{featured.summary}</p>
          <time dateTime={featured.publishedOn}>{featured.publishedOn}</time>
        </article>
        <div className="science-recent">
          <h3>新着記事</h3>
          <ul>
            {recent.map((article) => (
              <li key={article.id}>
                <p className="science-kicker">{categories[article.category]}</p>
                <Link href={"/science/" + article.id}>{article.title}</Link>
                <time dateTime={article.publishedOn}>{article.publishedOn}</time>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}