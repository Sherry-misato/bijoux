import { createClient } from "@supabase/supabase-js";
import { supabaseKey, supabaseUrl } from "../account/config";
import { poses, type Pose } from "../pause/poses";

function https(value: unknown) {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch { return false; }
}

export function validPose(value: unknown): value is Pose {
  if (!value || typeof value !== "object") return false;
  const p = value as Pose;
  const text = (value: unknown, limit: number) => typeof value === "string" && !!value.trim() && value.length <= limit;
  return typeof p.id === "string" && /^[a-z0-9-]{1,64}$/.test(p.id) && text(p.name, 100)
    && ["yoga", "ballet", "stretch"].includes(p.category) && ["入門", "初級"].includes(p.difficulty)
    && typeof p.seated === "boolean" && Number.isInteger(p.seconds) && p.seconds >= 10 && p.seconds <= 600
    && text(p.instructions, 2000) && text(p.caution, 1000)
    && Array.isArray(p.articleIds) && p.articleIds.length <= 20 && p.articleIds.every((id) => typeof id === "string" && /^\d+$/.test(id))
    && (p.image === null || !!p.image && https(p.image.src) && text(p.image.alt, 250) && https(p.image.source))
    && (p.video === undefined || https(p.video)) && (p.referenceUrl === undefined || https(p.referenceUrl));
}

export async function publicPoses() {
  if (!supabaseUrl || !supabaseKey) return poses;
  const client = createClient(supabaseUrl, supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data } = await client.from("pose_catalog").select("id,content").order("id").abortSignal(AbortSignal.timeout(2000));
  const merged = new Map(poses.map((pose) => [pose.id, pose]));
  for (const row of data ?? []) if (validPose(row.content) && row.content.id === row.id) merged.set(row.id, row.content);
  return [...merged.values()];
}
