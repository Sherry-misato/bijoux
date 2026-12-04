import type { Metadata } from "next";
import PausePage from "./PausePage";
import { publishedArticles } from "../science/published";
import { lessons, type Category } from "./pause-data";
import { validUuid } from "../notifications/push-types";
import { publicPoses } from "../operations/catalog";

export const metadata: Metadata = {
  title: "Pause",
  description: "デスクワークの合間に、椅子でできる短い運動と呼吸休憩。",
};

export default async function Page({ searchParams }: { searchParams: Promise<{ menu?: string | string[]; notice?: string | string[] }> }) {
  const { menu, notice } = await searchParams;
  const category = typeof menu === "string" && Object.hasOwn(lessons, menu) ? menu as Category : "stretch";
  const [publications, poses] = await Promise.all([publishedArticles(), publicPoses()]);
  const articles = publications.map(({ id, title, pause }) => ({ id, title, pause }));
  return <PausePage category={category} articles={articles} poses={poses} notice={validUuid(notice) ? notice : undefined} />;
}
