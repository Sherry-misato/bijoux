import { NextResponse } from "next/server";
import { accountServer } from "../../../account/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const client = await accountServer();
  const headers = { "Cache-Control": "private, no-store" };
  if (!client) return NextResponse.json({ configured: false, user: null }, { headers });
  const { data, error } = await client.auth.getUser();
  if (error && error.name !== "AuthSessionMissingError" && error.status !== 401 && error.status !== 403) {
    return NextResponse.json({ error: "Session unavailable" }, { status: 503, headers });
  }
  return NextResponse.json({ configured: true, user: data.user ? { id: data.user.id, email: data.user.email } : null }, { headers });
}
