"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { accountBrowser } from "../account/browser";
import { useAccount } from "../account/AccountProvider";

const features: Record<string, string> = {
  compare: "practice", pause: "pause", science: "science", growth: "growth",
  logs: "journal", learn: "dictionary", quiz: "quiz",
};

export async function activity(feature: string, key?: string) {
  const client = accountBrowser();
  if (!client || !globalThis.crypto?.randomUUID) return;
  const { data: { session } } = await client.auth.getSession();
  if (!session) return;
  const { data: consent } = await client.rpc("bijoux_activity_enabled");
  if (consent !== true) return;
  let id = crypto.randomUUID().toString();
  if (key) {
    const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key)));
    const hex = Array.from(bytes.slice(0, 16), (value) => value.toString(16).padStart(2, "0")).join("");
    id = [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
  }
  await client.rpc("bijoux_activity", { feature, event_id: id });
}

export default function Activity() {
  const path = usePathname();
  const { user } = useAccount();
  const owner = user?.id;
  useEffect(() => {
    const feature = features[path.split("/")[1]];
    if (owner && feature) void activity(feature).catch(() => undefined);
  }, [path, owner]);
  return null;
}

export function ActivityControls() {
  const { user } = useAccount();
  const [result, setResult] = useState<{ owner: string; enabled: boolean }>();
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const owner = user?.id;
  useEffect(() => {
    if (!owner) return;
    let active = true;
    void accountBrowser()?.rpc("bijoux_activity_enabled").then(({ data, error }) => {
      if (active && !error) setResult({ owner, enabled: Boolean(data) });
    });
    return () => { active = false; };
  }, [owner]);
  if (!owner) return null;
  return <section className="account-section">
    <h2>利用状況の共有</h2>
    <p>サービス改善のため、利用した機能と日付を集計します。評価値、動画、文章は収集しません。研究利用の同意とは別です。</p>
    <p role="status">{result?.owner === owner ? result.enabled ? "共有中" : "共有していません" : "共有状態を取得できません"}</p>
    {[true, false].map((enabled) => <button key={String(enabled)} type="button" className="bijoux-button secondary"
      disabled={busy} onClick={async () => {
        setBusy(true);
        try {
          const response = await accountBrowser()?.rpc("bijoux_activity_consent", { enabled });
          if (!response || response.error) throw Error();
          setError(false);
          setResult({ owner, enabled });
        } catch { setError(true); }
        finally { setBusy(false); }
      }}>{enabled ? "利用状況を共有する" : "共有を停止し、収集済みのデータを削除する"}</button>)}
    {error && <p role="alert">設定を保存できませんでした。</p>}
  </section>;
}
