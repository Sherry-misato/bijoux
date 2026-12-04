import initialArticles from "./articles.json";
import type { Category } from "../pause/pause-data";

export const categories = {
  cognition: "脳・集中力・認知機能",
  activity: "運動不足・身体的健康",
  stress: "ストレス・メンタルヘルス",
  sleep: "睡眠・疲労回復",
  gut: "腸内細菌・脳腸相関",
  aging: "健康寿命・加齢",
  movement: "ヨガ・バレエ・ダンス",
  research: "最新研究",
};

export type Article = {
  id: string;
  category: keyof typeof categories;
  featured: boolean;
  title: string;
  summary: string;
  paperTitle: string;
  authors: string[];
  journal: string;
  paperDate: string | null;
  publishedOn: string;
  updatedOn: string;
  updatedAt?: string;
  doi: string | null;
  originalUrl: string | null;
  peerReview: "reviewed" | "not_reviewed" | "unverified";
  background: string;
  purpose: string;
  methods: string;
  participants: string;
  results: string;
  numbers: string[];
  limitations: string;
  application: string;
  pause: Category[];
};

export function newestFirst(a: Article, b: Article) {
  return b.publishedOn.localeCompare(a.publishedOn) ||
    (b.paperDate ?? "").localeCompare(a.paperDate ?? "") || b.id.localeCompare(a.id);
}

export function comparePaperDate(a: Article, b: Article, ascending: boolean) {
  if (!a.paperDate || !b.paperDate) {
    return Number(Boolean(b.paperDate)) - Number(Boolean(a.paperDate)) || newestFirst(a, b);
  }
  const order = a.paperDate.localeCompare(b.paperDate);
  return (ascending ? order : -order) || newestFirst(a, b);
}

const updateTimeFormat = new Intl.DateTimeFormat("ja-JP", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Tokyo",
});

export function articleUpdate(article: Article) {
  if (article.updatedAt && Number.isFinite(Date.parse(article.updatedAt))) {
    return { dateTime: article.updatedAt, label: updateTimeFormat.format(new Date(article.updatedAt)) + " JST" };
  }
  return { dateTime: article.updatedOn, label: article.updatedOn };
}

export function latestUpdate(articles: Article[]) {
  const timestamp = (value: string) => Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(value) ? value + "T00:00:00+09:00" : value);
  return articles.map(articleUpdate).filter(({ dateTime }) => Number.isFinite(timestamp(dateTime)))
    .sort((a, b) => timestamp(b.dateTime) - timestamp(a.dateTime))[0];
}

export function initialScienceArticles(): Article[] {
  return (initialArticles as Article[]).slice().sort(newestFirst);
}
