import HomePage from "./HomePage";
import ScienceSection from "./science/ScienceSection";
import { publishedArticles } from "./science/published";

export const revalidate = 300;

export default async function Page() {
  return <HomePage science={<ScienceSection articles={await publishedArticles()} />} />;
}