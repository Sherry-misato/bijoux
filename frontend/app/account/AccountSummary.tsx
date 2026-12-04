"use client";

import Link from "next/link";
import { useAccount } from "./AccountProvider";
import { configured } from "./config";

export default function AccountSummary() {
  const { user, sessionError, status } = useAccount();
  return <section className="account-section">
    <h2>アカウント</h2>
    {user ? <p>{user.email ?? "ログイン中"}</p> : <p>{sessionError ? "ログイン状態を確認できませんでした。"
      : configured ? "ゲストとして利用中です。" : "アカウント機能が未設定のため、ゲストとして利用中です。"}</p>}
    {status && <p role="status">{status}</p>}
    <div className="growth-actions">
      {configured && !user && <Link className="bijoux-button secondary" href="/login">ログイン</Link>}
      <Link href="/settings" className="text-link">設定</Link>
      <Link href="/settings/privacy" className="text-link">データとプライバシー</Link>
    </div>
  </section>;
}
