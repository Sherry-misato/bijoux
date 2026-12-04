import { intervals, type Category } from "../pause/pause-data";

export type PushSettings = {
  enabled: boolean; paused: boolean; interval_minutes: number; weekdays: number[];
  starts: string; ends: string; timezone: string; category: Category;
  personalized: boolean; next_at?: string | null;
};
export const pushDefaults: PushSettings = {
  enabled: false, paused: false, interval_minutes: 60, weekdays: [1, 2, 3, 4, 5],
  starts: "09:00", ends: "18:00", timezone: "Asia/Tokyo", category: "stretch", personalized: true,
};
export const pushCategories = ["yoga", "ballet", "stretch", "breath", "walk"] as const;
export const validUuid = (input: unknown): input is string =>
  typeof input === "string" && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(input);

export function validatePushSettings(input: Partial<PushSettings> | null) {
  if (!input || typeof input.enabled !== "boolean" || typeof input.paused !== "boolean" ||
      typeof input.personalized !== "boolean" || !intervals.some((value) => input.interval_minutes === value) ||
      !Array.isArray(input.weekdays) || input.weekdays.length < 1 || input.weekdays.length > 7 ||
      !input.weekdays.every((day) => Number.isInteger(day) && day >= 0 && day <= 6) ||
      typeof input.starts !== "string" || typeof input.ends !== "string" ||
      ![input.starts, input.ends].every((value) => /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)) ||
      input.starts >= input.ends || !pushCategories.some((value) => input.category === value) ||
      typeof input.timezone !== "string" || !/^[A-Za-z][A-Za-z0-9_+/-]{0,79}$/.test(input.timezone)) return null;
  try { new Intl.DateTimeFormat("en", { timeZone: input.timezone }); } catch { return null; }
  return {
    enabled: input.enabled, paused: input.paused, interval_minutes: input.interval_minutes,
    starts: input.starts, ends: input.ends, weekdays: [...new Set(input.weekdays)],
    timezone: input.timezone, category: input.category, personalized: input.personalized,
  };
}
