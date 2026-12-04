import { NextResponse } from "next/server";
import { cronAuthorized, deliverPush, pushAdmin, pushConfig, type PushJob } from "../../../notifications/push-server";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request) {
  if (!cronAuthorized(request)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const admin = pushAdmin();
  const config = pushConfig();
  if (!admin || !config) return NextResponse.json({ error: "Push not configured" }, { status: 503 });
  const { data, error } = await admin.rpc("bijoux_push_claim");
  if (error) return NextResponse.json({ error: "Unable to claim reminders" }, { status: 503 });
  const jobs = data as PushJob[];
  const outcomes: Record<string, number> = {};
  for (let offset = 0; offset < jobs.length; offset += 4) {
    const batch = await Promise.allSettled(jobs.slice(offset, offset + 4).map((job) => deliverPush(admin, job, config)));
    for (const result of batch) {
      const state = result.status === "fulfilled" ? result.value : "unconfirmed";
      outcomes[state] = (outcomes[state] ?? 0) + 1;
    }
  }
  return NextResponse.json({ processed: jobs.length, outcomes });
}
