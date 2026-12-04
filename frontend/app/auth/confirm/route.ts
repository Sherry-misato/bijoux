import { NextResponse } from "next/server";
import { accountServer } from "../../account/server";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const token_hash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type");
  const client = await accountServer();
  if (client && token_hash && (type === "email" || type === "recovery")) {
    const { error } = await client.auth.verifyOtp({ token_hash, type });
    if (!error) return NextResponse.redirect(new URL(type === "recovery" ? "/reset-password" : "/profile", url.origin));
  }
  return NextResponse.redirect(new URL("/login?auth_error=1", url.origin));
}
