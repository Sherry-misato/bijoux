import { createClient } from "@supabase/supabase-js";
import { createECDH, createHash, timingSafeEqual } from "node:crypto";
import { sendNotification } from "web-push";
import { supabaseUrl } from "../account/config";
import type { PushSettings } from "./push-types";

export type PushJob = {
  id: string; user_id: string; device_id: string; revision: string;
  kind: "scheduled" | "test"; scheduled_at: string; expires_at: string; attempts: number;
};

export function pushAdmin() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return supabaseUrl && key ? createClient(supabaseUrl, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  }) : null;
}

export function pushConfig() {
  const publicKey = process.env.WEB_PUSH_PUBLIC_KEY?.trim();
  const privateKey = process.env.WEB_PUSH_PRIVATE_KEY?.trim();
  const subject = process.env.WEB_PUSH_SUBJECT?.trim();
  if (!publicKey || !privateKey || !subject || !/^(mailto:|https:\/\/)/.test(subject) ||
    !/^[A-Za-z0-9_-]{87}$/.test(publicKey) || !/^[A-Za-z0-9_-]{43}$/.test(privateKey)) return null;
  try {
    const contact = new URL(subject);
    if (contact.protocol === "mailto:" && !contact.pathname.includes("@")) return null;
    const pair = createECDH("prime256v1");
    pair.setPrivateKey(Buffer.from(privateKey, "base64url"));
    if (!pair.getPublicKey().equals(Buffer.from(publicKey, "base64url"))) return null;
  } catch { return null; }
  return { publicKey, privateKey, subject };
}

export function cronAuthorized(request: Request) {
  const expected = process.env.WEB_PUSH_CRON_SECRET;
  const actual = request.headers.get("authorization");
  if (!expected || expected.length < 32 || !actual) return false;
  const a = Buffer.from(actual);
  const b = Buffer.from("Bearer " + expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function trustedPushEndpoint(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 2048) return false;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.port || url.username || url.password || url.hash || url.pathname === "/") return false;
    const providers = ["push.services.mozilla.com", "notify.windows.com", "wns.windows.com", "notify.live.net", "push.apple.com"];
    return url.hostname === "fcm.googleapis.com" ||
      providers.some((host) => url.hostname === host || url.hostname.endsWith("." + host));
  } catch { return false; }
}

function stillInWindow(settings: PushSettings, now: Date) {
  const local = new Intl.DateTimeFormat("en-US", {
    timeZone: settings.timezone, weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(now);
  const value = (type: string) => local.find((part) => part.type === type)?.value;
  const clock = value("hour") + ":" + value("minute");
  const day = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(value("weekday") ?? "");
  return settings.weekdays.includes(day) && clock >= settings.starts.slice(0, 5) && clock < settings.ends.slice(0, 5);
}

export async function deliverPush(admin: NonNullable<ReturnType<typeof pushAdmin>>, job: PushJob, vapid: NonNullable<ReturnType<typeof pushConfig>>) {
  async function finish(state: "accepted" | "failed" | "cancelled" | "expired" | "pending", result?: number, available?: number) {
    const { error } = await admin.from("notification_jobs").update({
      state, result_code: result ?? null, updated_at: new Date().toISOString(),
      ...(available === undefined ? {} : { available_at: new Date(available).toISOString() }),
    }).eq("id", job.id).eq("state", "sending").eq("attempts", job.attempts);
    // Treat an unknown result as non-retryable. The row expires while left in sending.
    return error ? "unconfirmed" : state;
  }
  const deadline = Date.parse(job.expires_at);
  const [subscription, settings] = await Promise.all([
    admin.from("push_subscriptions").select("endpoint,p256dh,auth_key").eq("user_id", job.user_id).eq("device_id", job.device_id).maybeSingle(),
    job.kind === "test" ? Promise.resolve({ data: null, error: null }) :
      admin.from("notification_settings").select("*").eq("user_id", job.user_id).maybeSingle(),
  ]);
  if (subscription.error || settings.error) return finish("failed");
  const sub = subscription.data;
  const prefs = settings.data;
  if (!sub || !trustedPushEndpoint(sub.endpoint) ||
      (job.kind === "scheduled" && (!prefs?.enabled || prefs.paused || prefs.revision !== job.revision ||
        !stillInWindow(prefs, new Date())))) return finish("cancelled");
  const ttl = Math.min(120, Math.floor((deadline - Date.now()) / 1000));
  if (ttl < 1) return finish("expired");
  const query = job.kind === "test" ? "" : "?" + new URLSearchParams({ menu: prefs.category, notice: job.id });
  const destination = "/pause" + query + (prefs?.personalized ? "#pause-recommendation" : "#pause-menu");
  const tag = createHash("sha256").update(job.id).digest("base64url").slice(0, 30);
  try {
    const accepted = await sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth_key } }, JSON.stringify({
      title: job.kind === "test" ? "bijoux Pause・テスト通知" : "bijoux Pause",
      body: job.kind === "test" ? "この端末への通知を確認できます。" : "ひと息つけそうなら、短い休憩を取りませんか。",
      tag, destination, expiresAt: deadline,
    }), { vapidDetails: vapid, TTL: ttl, urgency: "normal", topic: tag, timeout: 6500 });
    return finish("accepted", accepted.statusCode);
  } catch (error) {
    const code = (error as { statusCode?: number }).statusCode;
    if (code === 404 || code === 410) {
      await admin.from("push_subscriptions").delete().eq("user_id", job.user_id).eq("device_id", job.device_id).eq("endpoint", sub.endpoint);
    }
    if ((code === 429 || code === 503) && job.kind === "scheduled" && job.attempts < 2) {
      const responseHeaders = (error as { headers?: Record<string, string> }).headers;
      const header = responseHeaders?.["retry-after"] ?? "";
      const requested = /^\d+$/.test(header) ? Number(header) * 1000 : Date.parse(header) - Date.now();
      const retryAt = Date.now() + Math.max(60_000, Number.isFinite(requested) ? requested : 0);
      if (retryAt < deadline) return finish("pending", code, retryAt);
    }
    return finish("failed", code);
  }
}
