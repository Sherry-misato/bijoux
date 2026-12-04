import { healthTable, personalizationTable, tables, type Data, type Row, type Table } from "./collections";
import { initialState } from "../pause/pause-data";
import { emptyPersonalization, recommendationKey } from "../pause/recommendation-data";

export const deviceEvent = "bijoux-device-updated";
export const keys = {
  practice: "bijoux-practice-analysis-v1", pause: "bijoux-pause-v1", growth: "bijoux-growth-v1",
  favorites: "bijoux-science-favorites", journal: "bijoux-journal-v1", todos: "bijoux-todos-v1",
  view: "bijyou-view-mode",
} as const;

let account: string | null = null;
export const activeAccount = () => account;
export function setActiveAccount(id: string | null) { account = id; }
export const scopedKey = (key: string, owner = account) => owner ? "bijoux:account:" + owner + ":" + key : key;

type Collection = Record<string, Data>;
type Pending = { table: Table; id: string; mutation: string };
type Meta = { base: Record<string, string>; pending: Record<string, Pending> };
type Consent = { records: boolean; health: boolean; research: boolean };
const noConsent: Consent = { records: false, health: false, research: false };
const metaKey = "sync-meta-v1";
const consentKey = "sync-consent-v1";
const rowKey = (table: Table, id: string) => table + ":" + id;
const parse = <T,>(key: string, fallback: T, owner = account): T => {
  const text = localStorage.getItem(scopedKey(key, owner));
  return text === null ? fallback : JSON.parse(text);
};
const write = (key: string, value: unknown, owner = account) =>
  localStorage.setItem(scopedKey(key, owner), JSON.stringify(value));
const meta = (): Meta => parse(metaKey, { base: {}, pending: {} });
const collection = (value: unknown, key = "id"): Collection => Object.fromEntries(
  (Array.isArray(value) ? value : []).filter((item) => item && item[key] != null)
    .map((item) => [String(item[key]), item]),
);
const singleton = (id: string, value: unknown): Collection => value && typeof value === "object" ? { [id]: value as Data } : {};
const defaults: Record<string, unknown> = {
  [keys.practice]: [], [keys.pause]: initialState, [keys.growth]: { name: "", goals: [], visits: [] },
  [keys.favorites]: [], [keys.journal]: [], [keys.view]: null,
  [recommendationKey]: emptyPersonalization,
};

const mapped: Partial<Record<Table, string>> = {
  practice_sessions: keys.practice, pause_sessions: keys.pause, pause_settings: keys.pause,
  pause_notices: keys.pause, profiles: keys.growth, goals: keys.growth, reading_history: keys.growth,
  bookmarks: keys.favorites, journal_entries: keys.journal, user_settings: keys.view,
  user_preferences: recommendationKey, recommendations: recommendationKey,
};

function encode(table: Table, value: unknown): Collection {
  const record = (value ?? {}) as Record<string, unknown>;
  switch (table) {
    case "practice_sessions": case "journal_entries": return collection(value);
    case "pause_sessions": return collection(record.sessions);
    case "pause_notices": return collection(record.notices, "at");
    case "pause_settings": return singleton("settings", record.settings);
    case "user_preferences": return singleton("pause", record.preferences);
    case "recommendations": return collection(record.history);
    case "profiles": return typeof record.name === "string" && record.name ? { profile: { name: record.name } } : {};
    case "goals": return collection(record.goals);
    case "reading_history":
      return collectionByVisit(record.visits);
    case "bookmarks": return Object.fromEntries((Array.isArray(value) ? value : []).filter((id) => typeof id === "string").map((id) => [id, {}]));
    case "user_settings": return ["auto", "mobile", "desktop"].includes(String(value)) ? { display: { mode: value } } : {};
    default: return {};
  }
}

function collectionByVisit(value: unknown): Collection {
  return Object.fromEntries((Array.isArray(value) ? value : []).map((item) => [String(item.day) + ":" + item.id, item]));
}

function decode(table: Table, current: unknown, values: Collection) {
  const rows = Object.values(values);
  const record = current && typeof current === "object" ? current : {};
  switch (table) {
    case "practice_sessions": return rows.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    case "journal_entries": return rows.sort((a, b) => String(b.date).localeCompare(String(a.date)));
    case "pause_sessions": return { ...record, sessions: rows.sort((a, b) => Number(b.completedAt) - Number(a.completedAt)) };
    case "pause_notices": return { ...record, notices: rows };
    case "pause_settings": return values.settings ? { ...record, settings: values.settings } : record;
    case "user_preferences": return { ...record, preferences: values.pause ?? emptyPersonalization.preferences };
    case "recommendations": return { ...record, history: rows.sort((a, b) => Number(b.createdAt) - Number(a.createdAt)) };
    case "profiles": return { ...record, name: values.profile?.name ?? "" };
    case "goals": return { ...record, goals: rows };
    case "reading_history": return { ...record, visits: rows.sort((a, b) => String(b.day).localeCompare(String(a.day))) };
    case "bookmarks": return Object.keys(values);
    case "user_settings": return values.display?.mode ?? "auto";
    default: return current;
  }
}

function currentValue(key: string, owner = account): unknown {
  return key === keys.view ? localStorage.getItem(scopedKey(key, owner)) : parse(key, defaults[key], owner);
}

function saveValue(key: string, value: unknown) {
  if (key === keys.view) localStorage.setItem(scopedKey(key), String(value));
  else write(key, value);
}

export function deviceGet(key: string) { return localStorage.getItem(scopedKey(key)); }
export function deviceSet(key: string, value: string) {
  const relevant = account ? tables.filter((table) => mapped[table] === key) : [];
  if (relevant.length) {
    const status = meta();
    const previous = currentValue(key);
    const next = key === keys.view ? value : JSON.parse(value);
    for (const table of relevant) {
      const before = encode(table, previous), after = encode(table, next);
      for (const id of new Set([...Object.keys(before), ...Object.keys(after)])) {
        if (JSON.stringify(before[id]) !== JSON.stringify(after[id])) {
          status.pending[rowKey(table, id)] = { table, id, mutation: globalThis.crypto?.randomUUID?.() ?? fallbackUuid() };
        }
      }
    }
    const original = localStorage.getItem(scopedKey(metaKey));
    write(metaKey, status);
    try { localStorage.setItem(scopedKey(key), value); }
    catch (error) {
      if (original === null) localStorage.removeItem(scopedKey(metaKey));
      else localStorage.setItem(scopedKey(metaKey), original);
      throw error;
    }
  } else {
    localStorage.setItem(scopedKey(key), value);
  }
  window.dispatchEvent(new Event(deviceEvent));
}

function fallbackUuid() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = bytes[6] & 15 | 64;
  bytes[8] = bytes[8] & 63 | 128;
  const raw = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return [raw.slice(0, 8), raw.slice(8, 12), raw.slice(12, 16), raw.slice(16, 20), raw.slice(20)].join("-");
}

export const getConsent = () => parse(consentKey, noConsent);
export function setConsent(value: Consent) {
  write(consentKey, value);
  window.dispatchEvent(new Event(deviceEvent));
}

function allowed(table: Table, consent: Consent) {
  return Boolean(mapped[table]) && consent.records && (!healthTable(table) || consent.health);
}

export class SyncSchemaError extends Error {}

async function requireResponse(response: Response) {
  if (response.ok) return;
  const { code } = (await response.json().catch(() => null)) ?? {};
  if (response.status === 503 && code === "SCHEMA_NOT_READY") {
    throw new SyncSchemaError("同期用のテーブルがまだ利用できません。SupabaseのSQLマイグレーションを確認してください。");
  }
  throw new Error("クラウド同期の通信に失敗しました。");
}

export async function synchronize(signal: AbortSignal) {
  const owner = account;
  if (!owner) return { conflicts: 0, personalizationUnavailable: false };
  const headers = { "x-bijoux-account": owner };
  const permitted = (table: Table) => !signal.aborted && account === owner && allowed(table, getConsent());
  const conflicts = new Set<string>();
  let personalizationUnavailable = false;
  async function check(response: Response, table: Table) {
    try { await requireResponse(response); return true; }
    catch (error) {
      if (!(error instanceof SyncSchemaError) || !personalizationTable(table)) throw error;
      personalizationUnavailable = true;
      return false;
    }
  }
  for (const item of Object.values(meta().pending)) {
    if (!permitted(item.table)) continue;
    const key = rowKey(item.table, item.id);
    const status = meta();
    const pending = status.pending[key];
    if (!pending) continue;
    const payload = encode(item.table, currentValue(mapped[item.table]!))[item.id] ?? null;
    const response = await fetch("/api/account/records", {
      method: "POST", signal, headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({ ...pending, payload, previous: status.base[key] ?? null }),
    });
    if (response.status === 409) { conflicts.add(key); continue; }
    if (!await check(response, item.table)) continue;
    const { version } = await response.json();
    if (!permitted(item.table)) return { conflicts: conflicts.size, personalizationUnavailable };
    const next = meta();
    next.base[key] = version;
    if (next.pending[key]?.mutation === pending.mutation) delete next.pending[key];
    write(metaKey, next);
  }
  for (const table of tables) {
    if (!permitted(table)) continue;
    const rows: Row[] = [];
    let after = "";
    for (;;) {
      const query = new URLSearchParams({ table, after });
      const response = await fetch("/api/account/records?" + query, { headers, signal, cache: "no-store" });
      if (!await check(response, table)) { rows.length = 0; break; }
      const page: Row[] = await response.json();
      rows.push(...page);
      if (page.length < 100) break;
      after = page[page.length - 1].id;
    }
    if (!permitted(table) || !rows.length) continue;
    const key = mapped[table]!;
    const current = currentValue(key);
    const values = encode(table, current);
    const status = meta();
    for (const row of rows) {
      const id = rowKey(table, row.id);
      if (status.pending[id]) continue;
      status.base[id] = row.version;
      if (row.payload === null) delete values[row.id];
      else values[row.id] = row.payload;
    }
    saveValue(key, decode(table, current, values));
    write(metaKey, status);
  }
  window.dispatchEvent(new Event(deviceEvent));
  return { conflicts: conflicts.size, personalizationUnavailable };
}

export function importGuest(includeHealth: boolean) {
  return importFrom(null, includeHealth);
}

function importFrom(owner: string | null, includeHealth: boolean) {
  if (!account) return 0;
  let added = 0;
  for (const table of tables) {
    const key = mapped[table];
    if (!key || (!includeHealth && healthTable(table))) continue;
    const guest = encode(table, currentValue(key, owner));
    const current = currentValue(key);
    const existing = deviceGet(key) === null ? {} : encode(table, current);
    const before = added;
    const { base } = meta();
    for (const [id, value] of Object.entries(guest)) {
      if (Object.hasOwn(existing, id) || base[rowKey(table, id)]) continue;
      existing[id] = value;
      added++;
    }
    if (added !== before) {
      const next = decode(table, current, existing);
      deviceSet(key, key === keys.view ? String(next) : JSON.stringify(next));
    }
  }
  return added;
}

export function exportAccountData() {
  return Object.fromEntries([...Object.keys(defaults), keys.todos].map((key) => [key, currentValue(key) ?? []]));
}

export function clearAccountCache(owner: string) {
  const prefix = scopedKey("", owner);
  for (const key of Object.keys(localStorage)) if (key.startsWith(prefix)) localStorage.removeItem(key);
}
