"use server";

import { revalidatePath } from "next/cache";
import { validPose } from "../operations/catalog";
import { adminAccount, scienceAdmin } from "../operations/server";

export async function operate(_previous: string, form: FormData) {
  const admin = await adminAccount();
  if (!admin) return "管理者権限が必要です。";
  try {
    const action = form.get("action");
    if (action === "pose") {
      const raw = form.get("content");
      if (typeof raw !== "string" || raw.length > 12000) return "入力が長すぎます。";
      const pose: unknown = JSON.parse(raw);
      if (!validPose(pose)) return "ポーズの項目・秒数・HTTPSリンクをご確認ください。";
      const { error } = await admin.client.rpc("bijoux_save_pose", { pose_id: pose.id, pose_content: pose });
      if (error) return "ポーズを保存できませんでした。";
      revalidatePath("/pause");
    } else {
      const id = form.get("id");
      if (typeof id !== "string" || !/^\d{1,12}$/.test(id) ||
        !["draft", "publish", "unpublish", "delete"].includes(String(action))) return "編集操作を確認してください。";
      const raw = form.get("content");
      if ((action === "delete" || action === "unpublish") && form.get("confirm") !== "on") return "公開状態の変更・削除を確認してください。";
      if (typeof raw !== "string" || raw.length > 20000) return "記事の入力が長すぎます。";
      const content = action === "draft" || action === "publish" ? JSON.parse(raw) : null;
      const response = await scienceAdmin("/" + id, {
        method: "POST", body: JSON.stringify({ action, content, reviewer: admin.user.id }),
      });
      if (!response?.ok) return "記事を更新できませんでした。入力とScienceの接続をご確認ください。";
      revalidatePath("/science");
      revalidatePath("/science/" + id);
      revalidatePath("/");
    }
    revalidatePath("/admin");
    return "更新しました。";
  } catch { return "入力形式を確認してください。"; }
}
