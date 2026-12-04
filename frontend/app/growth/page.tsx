import GrowthDashboard from "./GrowthDashboard";
import { publishedArticles } from "../science/published";

export default async function Page() {
  const articles = (await publishedArticles()).map(({ id, title }) => ({ id, title }));
  return <GrowthDashboard articles={articles} />;
}
