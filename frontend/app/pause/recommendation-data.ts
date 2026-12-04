import type { Category, Ratings } from "./pause-data";

export const recommendationKey = "bijoux-pause-personalization-v1";
export type Environment = "desk" | "quiet" | "room" | "path";
export type Experience = "beginner" | "active" | "ballet";
export type Posture = "any" | "seated" | "standing";
export type Preferences = {
  environment: Environment;
  experience: Experience;
  posture: Posture;
  minutes: number;
  likes: Category[];
  favorites: string[];
  avoidCategories: Category[];
  avoid: string[];
};
export type Context = Ratings & {
  mood: "" | "tense" | "low" | "settled";
  workMinutes: number | null;
  period: "" | "morning" | "day" | "evening";
  stop: boolean;
};
export type Recommendation = {
  id: string;
  exerciseId: string;
  category: Category;
  createdAt: number;
  version: string;
  reasons: string[];
};
export type Personalization = { preferences: Preferences; history: Recommendation[] };
export const defaultPreferences: Preferences = {
  environment: "desk", experience: "beginner", posture: "any", minutes: 3,
  likes: [], favorites: [], avoidCategories: [], avoid: [],
};
export const emptyPersonalization: Personalization = { preferences: defaultPreferences, history: [] };
export const emptyContext: Context = { fatigue: null, focus: null, mood: "", workMinutes: null, period: "", stop: false };
export const environmentLabels: Record<Environment, string> = {
  desk: "机の前（座位のみ）", quiet: "静かな共有スペース（座位のみ）",
  room: "立てる室内（壁や固定された台あり）", path: "安全に歩ける通路・屋外",
};
export const experienceLabels: Record<Experience, string> = { beginner: "初心者", active: "運動習慣あり", ballet: "バレエ経験あり" };
