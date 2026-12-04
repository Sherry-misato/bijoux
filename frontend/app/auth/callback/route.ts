import { NextResponse } from "next/server";
import { accountServer } from "../../account/server";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const next = url.searchParams.get("flow") === "recovery" ? "/reset-password" : "/profile";
  const client = await accountServer();
  if (client && code) {
    const { error } = await client.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(next, url.origin));
  }
  return NextResponse.redirect(new URL("/login?auth_error=1", url.origin));
}
