import { NextResponse } from "next/server";
import { accountServer, sameOrigin } from "../../../account/server";
import { isTable, personalizationTable } from "../../../account/collections";

export const dynamic = "force-dynamic";
const respond = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
const missingSchema = (code: string) => ["PGRST202", "PGRST205", "42P01", "42883"].includes(code);
const databaseError = (code: string, fallback: string) => missingSchema(code)
  ? respond({ error: "Schema not ready", code: "SCHEMA_NOT_READY" }, 503)
  : respond({ error: fallback }, 502);

export async function GET(request: Request) {
  const client = await accountServer();
  if (!client) return respond({ error: "Unavailable" }, 503);
  const { data: { user } } = await client.auth.getUser();
  if (!user) return respond({ error: "Unauthenticated" }, 401);
  if (request.headers.get("x-bijoux-account") !== user.id) return respond({ error: "Account changed" }, 403);
  const params = new URL(request.url).searchParams;
  const table = params.get("table");
  if (!isTable(table)) return respond({ error: "Invalid collection" }, 400);
  const after = params.get("after");
  let query = client.from(table).select("id,payload,version").eq("user_id", user.id).order("id").limit(100);
  if (after) query = query.gt("id", after);
  const { data, error } = await query;
  return error ? databaseError(error.code, "Unable to read records") : respond(data);
}

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export async function POST(request: Request) {
  if (!sameOrigin(request)) return respond({ error: "Forbidden origin" }, 403);
  const client = await accountServer();
  if (!client) return respond({ error: "Unavailable" }, 503);
  const { data: { user } } = await client.auth.getUser();
  if (!user) return respond({ error: "Unauthenticated" }, 401);
  if (request.headers.get("x-bijoux-account") !== user.id) return respond({ error: "Account changed" }, 403);
  if (Number(request.headers.get("content-length")) > 3_000_000) return respond({ error: "Record too large" }, 413);
  const text = await request.text();
  if (text.length > 3_000_000) return respond({ error: "Record too large" }, 413);
  let item;
  try { item = JSON.parse(text); } catch { return respond({ error: "Invalid JSON" }, 400); }
  if (!item || !isTable(item.table) || typeof item.id !== "string" || !/^[a-z0-9:_-]{1,200}$/i.test(item.id) ||
      typeof item.mutation !== "string" || !uuid.test(item.mutation) ||
      !(item.previous === null || (typeof item.previous === "string" && uuid.test(item.previous))) ||
      !(item.payload === null || (typeof item.payload === "object" && !Array.isArray(item.payload)))) {
    return respond({ error: "Invalid record" }, 400);
  }
  const { data, error } = await client.rpc(personalizationTable(item.table) ? "bijoux_write_personalization_record" : "bijoux_write_record", {
    target: item.table, record_id: item.id, previous: item.previous, mutation: item.mutation, value: item.payload,
  });
  if (error) return databaseError(error.code, "Unable to save record");
  return data ? respond({ version: data }) : respond({ error: "Conflict" }, 409);
}
