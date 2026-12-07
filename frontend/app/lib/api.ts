import { deviceGet, deviceSet, keys } from "../account/device";

export type Pas = {
  id: number;
  french: string;
  japanese: string;
  french_meaning: string;
  meaning: string;
  movement: string;
  caution: string;
  used_scene: string;
  sample_video_url: string | null;
};

export type LessonLog = {
  id: number;
  date: string;
  content: string;
  created_at: string;
};

export type Todo = {
  id: number;
  content: string;
  done: boolean;
  created_at: string;
};

export type QuizQuestion = {
  id: number;
  question: string;
  choices: string[];
  answer_index: number;
};

// ---- レッスン日記 ----
const localRows = <T,>(key: string): T[] => JSON.parse(deviceGet(key) ?? "[]");
const saveRows = <T,>(key: string, items: T[]) => deviceSet(key, JSON.stringify(items));
const localId = () => Date.now() * 1000 + Math.floor(Math.random() * 1000);

export async function fetchLogs() {
  return localRows<LessonLog>(keys.journal).sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
}
export async function createLog(data: { date: string; content: string }) {
  const item = { ...data, id: localId(), created_at: new Date().toISOString() };
  saveRows(keys.journal, [item, ...localRows<LessonLog>(keys.journal)]);
  return item;
}
export async function updateLog(id: number, data: { date: string; content: string }) {
  const rows = localRows<LessonLog>(keys.journal);
  const existing = rows.find((item) => item.id === id);
  if (!existing) throw new Error("日記が見つかりません");
  const updated = { ...existing, ...data };
  saveRows(keys.journal, rows.map((item) => item.id === id ? updated : item));
  return updated;
}
export async function deleteLog(id: number) {
  saveRows(keys.journal, localRows<LessonLog>(keys.journal).filter((item) => item.id !== id));
  return { message: "削除しました" };
}

// ---- TODO ----
export async function fetchTodos() { return localRows<Todo>(keys.todos); }
export async function createTodo(content: string) {
  const item = { id: localId(), content, done: false, created_at: new Date().toISOString() };
  saveRows(keys.todos, [item, ...localRows<Todo>(keys.todos)]);
  return item;
}
export async function updateTodo(id: number, data: { content?: string; done?: boolean }) {
  const rows = localRows<Todo>(keys.todos);
  const existing = rows.find((item) => item.id === id);
  if (!existing) throw new Error("課題が見つかりません");
  const updated = { ...existing, ...data };
  saveRows(keys.todos, rows.map((item) => item.id === id ? updated : item));
  return updated;
}
export async function deleteTodo(id: number) {
  saveRows(keys.todos, localRows<Todo>(keys.todos).filter((item) => item.id !== id));
  return { message: "削除しました" };
}
