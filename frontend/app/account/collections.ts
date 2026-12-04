export const tables = [
  "profiles", "user_settings", "practice_sessions", "practice_videos", "pause_sessions",
  "pause_settings", "pause_notices", "journal_entries", "goals", "bookmarks", "reading_history",
  "user_preferences", "recommendations",
] as const;
export type Table = typeof tables[number];
export type Data = Record<string, unknown>;
export type Row = { id: string; payload: Data | null; version: string };
export function isTable(value: unknown): value is Table {
  return typeof value === "string" && tables.some((table) => table === value);
}
export const personalizationTable = (table: Table) => table === "user_preferences" || table === "recommendations";
export const healthTable = (table: Table) => personalizationTable(table) ||
  ["pause_sessions", "pause_settings", "pause_notices"].includes(table);
