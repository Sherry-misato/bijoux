import nextEnv from "@next/env";
import { lookup } from "node:dns/promises";

nextEnv.loadEnvConfig(process.cwd(), false, { info() {}, error() {} });
const rawUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
const url = parseUrl(rawUrl);
const publicKey = isPublicKey(key);
const googleRequested = process.env.NEXT_PUBLIC_BIJOUX_GOOGLE_ENABLED === "1";
console.log("Supabase URL: " + (url ? "loaded" : "missing or invalid"));
console.log("Supabase publishable key: " + (publicKey ? "public format recognized" : key ? "unrecognized or non-public; not sent" : "missing"));
console.log("App Google login: " + (googleRequested ? "enabled" : "disabled"));

function isPublicKey(value) {
  if (!value) return false;
  if (/^sb_publishable_[A-Za-z0-9_-]+$/.test(value)) return true;
  if (!/^[\w-]+\.[\w-]+\.[\w-]+$/.test(value)) return false;
  try {
    return JSON.parse(Buffer.from(value.split(".")[1], "base64url").toString()).role === "anon";
  } catch {
    return false;
  }
}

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

function networkFailure(error) {
  const code = error?.cause?.code ?? error?.code;
  if (["ENOTFOUND", "EAI_AGAIN"].includes(code)) return "DNS lookup failed";
  if (["EACCES", "EPERM"].includes(code)) return "connection denied by the local environment";
  if (code === "ECONNREFUSED") return "TCP connection refused";
  if (code === "ECONNRESET") return "connection reset";
  if (["ENETUNREACH", "EHOSTUNREACH"].includes(code)) return "network or host unreachable";
  if (error?.name === "TimeoutError" || ["ETIMEDOUT", "UND_ERR_CONNECT_TIMEOUT"].includes(code)) return "connection or request timed out";
  if (["CERT_HAS_EXPIRED", "UNABLE_TO_VERIFY_LEAF_SIGNATURE", "SELF_SIGNED_CERT_IN_CHAIN", "DEPTH_ZERO_SELF_SIGNED_CERT", "ERR_TLS_CERT_ALTNAME_INVALID"].includes(code)) return "TLS certificate verification failed";
  if (error?.cause?.message === "unexpected redirect") return "unexpected redirect; check the Project URL";
  return "request failed before an HTTP response was received";
}

if (!url || !publicKey) {
  process.exitCode = 1;
} else {
  const checks = [
    ["202612030001", "profiles", "id", "private"],
    ["202612030002", "recommendations", "id", "private"],
    ["202612030003", "notification_settings", "user_id", "private"],
    ["202612030004", "pose_catalog", "id", "public"],
  ];
  const [dns, authResult, ...records] = await Promise.allSettled([
    lookup(url.hostname.replace(/^\[|\]$/g, "")),
    probe("/auth/v1/settings"),
    ...checks.map(([, table, column]) => probe("/rest/v1/" + table + "?select=" + column + "&limit=0")),
  ]);
  console.log("DNS: " + (dns.status === "fulfilled" ? "resolved" : networkFailure(dns.reason)));
  if (authResult.status === "rejected") {
    console.log("Auth endpoint: " + networkFailure(authResult.reason));
    process.exitCode = 1;
  } else {
    const auth = authResult.value;
    console.log("Auth endpoint: HTTP " + auth.status);
    if (auth.status !== 200 || !auth.body?.external) {
      if (auth.status === 401 || auth.status === 403) console.log("Check the public key and Project URL in the same Supabase project.");
      if (auth.status >= 500 || auth.status === 404) console.log("Check the project status and Project URL in the Supabase Dashboard.");
      process.exitCode = 1;
    } else {
      const provider = (value) => value === true ? "enabled" : value === false ? "disabled" : "unknown";
      console.log("Email provider: " + provider(auth.body.external.email));
      console.log("Google provider: " + provider(auth.body.external.google));
      if (googleRequested && auth.body.external.google !== true) process.exitCode = 1;
      if (typeof auth.body.disable_signup === "boolean") {
        console.log("Email registration: " + (auth.body.disable_signup ? "disabled" : "allowed"));
      }
      if (typeof auth.body.mailer_autoconfirm === "boolean") {
        console.log("Email confirmation: " + (auth.body.mailer_autoconfirm ? "automatic confirmation" : "email link required"));
      }
    }
  }
  for (const [index, result] of records.entries()) {
    const [migration, table, , visibility] = checks[index];
    const label = "Data API " + migration + " (" + table + "): ";
    if (result.status === "rejected") {
      console.log(label + networkFailure(result.reason));
      process.exitCode = 1;
      continue;
    }
    const { status, body } = result.value;
    const denied = (status === 401 || status === 403) && body?.code === "42501";
    const exposed = status === 200 && Array.isArray(body);
    const schema = body?.code === "PGRST205" || body?.code === "42P01" ? "missing from API schema"
      : denied ? "access denied to guests"
      : exposed ? (visibility === "public" ? "public read available" : "query allowed for guests; review grants and RLS")
      : "schema status unconfirmed";
    console.log(label + "HTTP " + status + " — " + schema);
    if (visibility === "private" ? !denied : !exposed) process.exitCode = 1;
  }
}
