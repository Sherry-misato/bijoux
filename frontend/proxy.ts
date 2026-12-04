import { NextResponse, type NextRequest } from "next/server";
import { initialScienceArticles } from "./app/science/articles";
import { publishedArticles } from "./app/science/published";

export const config = { matcher: "/science/:id" };

const initialIds = new Set(initialScienceArticles().map(({ id }) => id));

export async function proxy(request: NextRequest) {
  const id = request.nextUrl.pathname.split("/").filter(Boolean).at(-1);
  const managed = process.env.SCIENCE_API_URL && (process.env.SCIENCE_ADMIN_SECRET?.length ?? 0) >= 32;
  if (id === "bookmarks" || (!managed && id && initialIds.has(id))) return NextResponse.next();
  if (id && /^\d+$/.test(id) && (await publishedArticles()).some((article) => article.id === id)) {
    return NextResponse.next();
  }

  // Reject unknown articles before the App Router starts streaming its response.
  return NextResponse.rewrite(new URL("/__bijoux_not_found", request.url), { status: 404 });
}
