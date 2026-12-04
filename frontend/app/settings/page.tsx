"use client";

import Link from "next/link";
import { useState } from "react";
import PageHeader from "../components/PageHeader";
import ViewModeToggleBar from "../components/ViewModeToggleBar";
import AccountSummary from "../account/AccountSummary";
import { useAccount } from "../account/AccountProvider";
import { accountBrowser } from "../account/browser";
import { unregisterOnLogout } from "../notifications/push-client";

export default function Page() {
  const { user } = useAccount();
  const [error, setError] = useState("");
  const [signingOut, setSigningOut] = useState(false);
  return <div className="content-shell account-page">
    <PageHeader title="設定" description="アカウントと、この端末での表示方法を管理する。" />
    <AccountSummary />
    <ViewModeToggleBar />
    <div className="growth-actions"><Link href="/settings/notifications" className="text-link">休憩の通知と端末</Link></div>
    {user && <button className="bijoux-button secondary" type="button" disabled={signingOut} onClick={async () => {
      setSigningOut(true);
      try {
        const client = accountBrowser();
        if (!client) throw new Error();
        await unregisterOnLogout(user.id);
        const { error } = await client.auth.signOut({ scope: "local" });
        if (error) throw error;
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- Reload providers with the updated auth cookies.
        window.location.assign("/");
      } catch { setError("ログアウトまたはこの端末の通知解除を完了できませんでした。接続を確認してください。"); }
      finally { setSigningOut(false); }
    }}>この端末でログアウト</button>}
    {error && <p role="alert">{error}</p>}
    <div className="growth-actions"><Link className="text-link" href="/privacy">プライバシーポリシー</Link>
      <Link className="text-link" href="/terms">利用規約</Link></div>
  </div>;
}
