import nextEnv from "@next/env";

nextEnv.loadEnvConfig(process.cwd(), false, { info() {}, error() {} });
const rawUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
const url = parseUrl(rawUrl);
console.log("Supabase URL: " + (url ? "loaded" : "missing or invalid"));
console.log("Supabase publishable key: " + (key ? "loaded" : "missing"));

function parseUrl(value) {
  try {
    const parsed = new URL(value);
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname);
    if ((parsed.protocol === "https:" || (local && parsed.protocol === "http:")) &&
        !parsed.username && !parsed.password && !parsed.search && !parsed.hash && parsed.pathname === "/") return parsed;
  } catch {}
  return null;
}

async function probe(path) {
  const response = await fetch(new URL(path, url), {
    headers: { apikey: key },
    redirect: "error",
    signal: AbortSignal.timeout(10_000),
  });
  return { status: response.status, body: await response.json().catch(() => null) };
}

if (!url || !key) {
  process.exitCode = 1;
} else {
  try {
    const checks = [
      ["202612030001", "profiles", "id"],
      ["202612030002", "recommendations", "id"],
      ["202612030003", "notification_settings", "user_id"],
    ];
    const [auth, ...records] = await Promise.all([
      probe("/auth/v1/settings"),
      ...checks.map(([, table, column]) => probe("/rest/v1/" + table + "?select=" + column + "&limit=0")),
    ]);
    console.log("Auth endpoint: HTTP " + auth.status);
    if (auth.status === 200 && auth.body?.external) {
      console.log("Email provider: " + (auth.body.external.email ? "enabled" : "disabled"));
      console.log("Email registration: " + (auth.body.disable_signup ? "disabled" : "allowed"));
      if (typeof auth.body.mailer_autoconfirm === "boolean") {
        console.log("Email confirmation: " + (auth.body.mailer_autoconfirm ? "automatic confirmation" : "email link required"));
      }
    }
    for (const [index, record] of records.entries()) {
      const [migration, table] = checks[index];
      const code = record.body?.code;
      const schema = code === "PGRST205" || code === "42P01" ? "missing from API schema"
        : code === "42501" ? "access denied to guests"
        : record.status === 200 ? "query allowed for guests; review grants and RLS"
        : "schema status unconfirmed (HTTP " + record.status + ")";
      console.log("Data API " + migration + " (" + table + "): " + schema);
    }
    if (auth.status !== 200 || records.some(({ body }) => body?.code !== "42501")) process.exitCode = 1;
  } catch {
    console.error("Supabase connection could not be verified.");
    process.exitCode = 1;
  }
}
