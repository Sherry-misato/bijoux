"use client";

import { accountBrowser } from "./browser";
import { activeAccount, getConsent } from "./device";

async function storage(id: string, requireSync = true) {
  const client = accountBrowser();
  const actor = activeAccount();
  if (!client || !actor || (requireSync && !getConsent().records) || !/^[a-z0-9-]{1,120}$/i.test(id)) throw new Error("クラウド同期を有効にしてください。");
  const { data: { user } } = await client.auth.getUser();
  if (user?.id !== actor || activeAccount() !== actor) throw new Error("アカウントが切り替わりました。");
  return { client, actor, bucket: client.storage.from("bijoux-private"), path: actor + "/" + id };
}

export async function uploadMedia(id: string, file: Blob, preserveExisting = false) {
  if (file.size > 50 * 1024 * 1024 || !["video/mp4", "video/webm", "video/quicktime"].includes(file.type)) {
    throw new Error("50MB以下のMP4、WebM、MOVを選択してください。");
  }
  const { client, actor, bucket, path } = await storage(id);
  const { error } = await bucket.upload(path, file, { contentType: file.type, upsert: !preserveExisting });
  if (preserveExisting && error && "statusCode" in error && String(error.statusCode) === "409") return;
  if (error) throw new Error("動画をクラウドに保存できませんでした。");
  const { error: metadataError } = await client.from("practice_videos").upsert({
    user_id: actor, id, payload: { path, mime: file.type, size: file.size }, updated_at: new Date().toISOString(),
  });
  if (metadataError) throw new Error("動画情報の更新に失敗しました。再試行してください。");
}

export async function openMedia(id: string) {
  const { bucket, path } = await storage(id);
  const { data, error } = await bucket.createSignedUrl(path, 300);
  if (!data || error) throw new Error("クラウドに保存された動画を開けませんでした。");
  return data.signedUrl;
}

export async function removeMedia(id: string) {
  const { client, actor, bucket, path } = await storage(id, false);
  const { error } = await bucket.remove([path]);
  if (error) throw new Error("クラウド動画を削除できませんでした。");
  const { error: metadataError } = await client.from("practice_videos").update({ payload: null, updated_at: new Date().toISOString() })
    .eq("user_id", actor).eq("id", id);
  if (metadataError) throw new Error("クラウド動画情報を更新できませんでした。");
}
