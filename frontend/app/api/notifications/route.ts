import { NextResponse } from "next/server";
import { accountServer, sameOrigin } from "../../account/server";
import { deliverPush, pushAdmin, pushConfig, trustedPushEndpoint, type PushJob } from "../../notifications/push-server";
import { validUuid, validatePushSettings } from "../../notifications/push-types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const reply = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

async function actor(request: Request) {
  const session = await accountServer();
  if (!session) return null;
  const { data: { user } } = await session.auth.getUser();
  return user?.id === request.headers.get("x-bijoux-account") ? user : null;
}

export async function GET(request: Request) {
  const config = pushConfig();
  const admin = pushAdmin();
  if (!config || !admin) return reply({ ready: false });
  const user = await actor(request);
  if (!user) return reply({ error: "Unauthenticated" }, 401);
  const [settings, devices, jobs, worker] = await Promise.all([
    admin.from("notification_settings").select("enabled,paused,interval_minutes,starts,ends,weekdays,timezone,category,personalized,next_at").eq("user_id", user.id).maybeSingle(),
    admin.from("push_subscriptions").select("device_id,label,permission,updated_at").eq("user_id", user.id).order("updated_at", { ascending: false }),
    admin.from("notification_jobs").select("id,device_id,scheduled_at,state,kind").eq("user_id", user.id).order("scheduled_at", { ascending: false }).limit(8),
    admin.from("notification_worker_status").select("checked_at").eq("id", true).maybeSingle(),
  ]);
  if ([settings, devices, jobs, worker].some(({ error }) => error)) return reply({ ready: false, database: false });
  return reply({ ready: true, publicKey: config.publicKey, cronReady: (process.env.WEB_PUSH_CRON_SECRET?.length ?? 0) >= 32,
    checkedAt: worker.data?.checked_at ?? null, settings: settings.data, devices: devices.data, jobs: jobs.data });
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return reply({ error: "Forbidden" }, 403);
  const user = await actor(request);
  if (!user) return reply({ error: "Unauthenticated" }, 401);
  const config = pushConfig();
  const admin = pushAdmin();
  if (!admin) return reply({ error: "Push not configured" }, 503);
  const text = await request.text();
  if (text.length > 10_000) return reply({ error: "Too large" }, 413);
  let body;
  try { body = JSON.parse(text); } catch { return reply({ error: "Invalid JSON" }, 400); }
  if (!body || typeof body !== "object") return reply({ error: "Invalid request" }, 400);

  if (body.action === "unregister" && validUuid(body.deviceId)) {
    const { error } = await admin.from("push_subscriptions").delete().eq("user_id", user.id).eq("device_id", body.deviceId);
    return error ? reply({ error: "Unable to unregister" }, 503) : reply({ ok: true });
  }
  if (!config) return reply({ error: "Push not configured" }, 503);
  if (body.action === "register" && validUuid(body.deviceId)) {
    const sub = body.subscription;
    const label = typeof body.label === "string" ? body.label.trim() : "";
    if (!label || label.length > 60 || !trustedPushEndpoint(sub?.endpoint) ||
        typeof sub?.keys?.p256dh !== "string" || !/^[A-Za-z0-9_-]{87}$/.test(sub.keys.p256dh) ||
        typeof sub?.keys?.auth !== "string" || !/^[A-Za-z0-9_-]{22}$/.test(sub.keys.auth)) {
      return reply({ error: "Unsupported subscription" }, 400);
    }
    const { data, error } = await admin.rpc("bijoux_push_register", {
      actor: user.id, device: body.deviceId, title: label, destination: sub.endpoint,
      public_key: sub.keys.p256dh, secret: sub.keys.auth,
    });
    if (error?.code === "23505" || data === false) return reply({ error: "Device already registered or device limit reached" }, 409);
    return error ? reply({ error: "Unable to register" }, 503) : reply({ ok: true });
  }
  if (body.action === "settings") {
    const settings = validatePushSettings(body.settings);
    if (!settings) return reply({ error: "Invalid schedule" }, 400);
    const { error } = await admin.rpc("bijoux_push_configure", { actor: user.id, config: settings });
    return error ? reply({ error: "Unable to save schedule" }, 503) : reply({ ok: true });
  }
  if (body.action === "adjust" && [0, 5, 15, 30].includes(body.delay) && (body.job === null || validUuid(body.job))) {
    const { data, error } = await admin.rpc("bijoux_push_adjust", { actor: user.id, occurrence: body.job, delay: body.delay });
    if (error) return reply({ error: "Unable to adjust schedule" }, 503);
    return data ? reply({ ok: true }) : reply({ error: "Reminder no longer active" }, 409);
  }
  if (body.action === "test" && validUuid(body.deviceId)) {
    const { data, error } = await admin.rpc("bijoux_push_test", { actor: user.id, device: body.deviceId });
    if (error) return reply({ error: "Unable to prepare test" }, 503);
    if (!data?.length) return reply({ error: "Test limited or device missing" }, 429);
    const state = await deliverPush(admin, data[0] as PushJob, config);
    return reply({ state }, state === "accepted" ? 200 : 502);
  }
  return reply({ error: "Invalid action" }, 400);
}
