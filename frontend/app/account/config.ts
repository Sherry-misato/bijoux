function projectUrl(value: string | undefined) {
  if (!value) return undefined;
  try {
    const url = new URL(value.trim());
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if ((url.protocol === "https:" || (local && url.protocol === "http:")) &&
        !url.username && !url.password && !url.search && !url.hash && url.pathname === "/") return url.origin;
  } catch {}
  return undefined;
}

export const supabaseUrl = projectUrl(process.env.NEXT_PUBLIC_SUPABASE_URL);
export const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() || undefined;
export const configured = Boolean(supabaseUrl && supabaseKey);
export const googleEnabled = process.env.NEXT_PUBLIC_BIJOUX_GOOGLE_ENABLED === "1";
