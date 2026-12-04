import { publishedArticles } from "../published";
import Bookmarks from "./Bookmarks";

export default async function Page() {
  return <Bookmarks articles={await publishedArticles()} />;
}
