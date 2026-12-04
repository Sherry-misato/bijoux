import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { supabaseUrl } from "../../../account/config";
import { accountServer, sameOrigin } from "../../../account/server";

const reply = (error: string, status: number) => NextResponse.json({ error }, { status, headers: { "Cache-Control": "private, no-store" } });

export async function POST(request: Request) {
  if (!sameOrigin(request)) return reply("Forbidden origin", 403);
  const account = await accountServer();
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!account || !secret || !supabaseUrl) return reply("Deletion is not configured", 503);
  const { data: { user } } = await account.auth.getUser();
  if (!user) return reply("Unauthenticated", 401);
  if (request.headers.get("x-bijoux-account") !== user.id) return reply("Account changed", 403);
  const intent = await request.json().catch(() => null);
  if (intent?.confirmation !== "削除") return reply("Confirmation required", 400);
  const admin = createClient(supabaseUrl, secret, { auth: { persistSession: false, autoRefreshToken: false } });
  const bucket = admin.storage.from("bijoux-private");
  // The application uses flat filenames under each user's UUID prefix.
  for (;;) {
    const { data, error } = await bucket.list(user.id, { limit: 100, offset: 0 });
    if (error || data.some((entry) => !entry.id)) return reply("Unable to enumerate private media", 502);
    if (!data.length) break;
    const { error: removeError } = await bucket.remove(data.map((entry) => user.id + "/" + entry.name));
    if (removeError) return reply("Unable to delete private media", 502);
  }
  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) return reply("Unable to delete account", 502);
  await account.auth.signOut({ scope: "local" }).catch(() => undefined);
  return NextResponse.json({ deleted: true }, { headers: { "Cache-Control": "private, no-store" } });
}
