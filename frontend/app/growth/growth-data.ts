import type { Angles } from "../compare/pose-math";
import type { Timeline } from "../compare/pose-series";
import type { LessonLog } from "../lib/api";
import { localDate } from "../lib/localDate";
import type { Session } from "../pause/pause-data";
import { deviceGet, deviceSet } from "../account/device";

export const practiceKey = "bijoux-practice-analysis-v1";
export const growthKey = "bijoux-growth-v1";
export const localChange = "bijoux-growth-changed";

export type PracticeRecord = {
  id: string; createdAt: string; movement: string; notes: string; syncOffset: number;
  conditions?: string; phase?: string; teacher?: string; reflection?: string; nextGoal?: string;
  minutes?: number;
  snapshot: { modelTime?: number; ownTime?: number; model?: Angles; own?: Angles; differences: Angles };
  timeline: Timeline | null;
};
export type ScienceVisit = { id: string; day: string; read: boolean };
export const metrics = { pauses: "休憩回数", practice: "練習回数", minutes: "運動時間（分）", papers: "読了した論文数" } as const;
export type Goal = { id: string; title: string; metric: keyof typeof metrics; period: "day" | "week" | "month"; target: number; movement?: string };
export type GrowthData = { name: string; goals: Goal[]; visits: ScienceVisit[] };
export const emptyGrowth: GrowthData = { name: "", goals: [], visits: [] };
export type Activity = { id: string; day: string; kind: "practice" | "pause" | "journal" | "science"; title: string; seconds?: number; read?: boolean };

export function readLocal<T>(key: string, fallback: T): T {
  const value = deviceGet(key);
  if (value === null) return fallback;
  const parsed: unknown = JSON.parse(value);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed) !== Array.isArray(fallback)) {
    throw new Error("Invalid data");
  }
  return parsed as T;
}

export function updateLocal<T>(key: string, fallback: T, change: (value: T) => T) {
  const next = change(readLocal(key, fallback));
  deviceSet(key, JSON.stringify(next));
  window.dispatchEvent(new Event(localChange));
}

export function activities(practice: PracticeRecord[], sessions: Session[], logs: LessonLog[], visits: ScienceVisit[]): Activity[] {
  return [
    ...practice.map((item): Activity => ({ id: item.id, day: localDate(new Date(item.createdAt)), kind: "practice", title: item.movement,
      seconds: item.minutes === undefined ? undefined : item.minutes * 60 })),
    ...sessions.map((item): Activity => ({ id: item.id, day: localDate(new Date(item.completedAt)), kind: "pause", title: item.category, seconds: item.seconds })),
    ...logs.map((item): Activity => ({ id: String(item.id), day: item.date, kind: "journal", title: item.content })),
    ...visits.map((item): Activity => ({ id: item.id, day: item.day, kind: "science", title: item.id, read: item.read })),
  ].sort((a, b) => b.day.localeCompare(a.day));
}

export function periodStart(now: Date, period: Goal["period"]) {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (period === "week") start.setDate(start.getDate() - (start.getDay() + 6) % 7);
  if (period === "month") start.setDate(1);
  return localDate(start);
}

export function metricValue(all: Activity[], metric: Goal["metric"], movement?: string) {
  if (metric === "papers") return new Set(all.filter((event) => event.kind === "science" && event.read).map(({ id }) => id)).size;
  if (metric === "practice") return all.filter(({ kind, title }) => kind === "practice" && (!movement || title === movement)).length;
  if (metric === "pauses") return all.filter(({ kind }) => kind === "pause").length;
  return all.reduce((sum, event) => sum + (event.seconds ?? 0), 0) / 60;
}

export function streak(all: Activity[], now: Date) {
  const days = new Set(all.filter(({ kind, read }) => kind !== "science" || read).map(({ day }) => day));
  const date = new Date(now);
  if (!days.has(localDate(date))) date.setDate(date.getDate() - 1);
  let count = 0;
  while (days.has(localDate(date))) {
    count++;
    date.setDate(date.getDate() - 1);
  }
  return count;
}

export function csvCell(value: string | number | null | undefined) {
  const text = String(value ?? "");
  const safe = typeof value === "string" && /^[\s\uFEFF]*[=+@-]/.test(text) ? "'" + text : text;
  return '"' + safe.replaceAll('"', '""') + '"';
}

export function downloadCsv(name: string, rows: (string | number | null | undefined)[][]) {
  const blob = new Blob(["\uFEFF", rows.map((row) => row.map(csvCell).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name + ".csv";
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
