import GrowthDashboard from "../growth/GrowthDashboard";
import { publishedArticles } from "../science/published";
import Link from "next/link";

export default async function ProfilePage() {
  const articles = (await publishedArticles()).map(({ id, title }) => ({ id, title }));
  return <><GrowthDashboard profile articles={articles} />
    <div className="content-shell"><Link className="text-link" href="/feedback">感想・改善要望を送る</Link></div>
  </>;
}
