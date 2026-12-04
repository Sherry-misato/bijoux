"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import PageHeader from "../components/PageHeader";
import { accountBrowser } from "./browser";
import { configured, googleEnabled } from "./config";
import { useAccount } from "./AccountProvider";

const titles = { login: "ログイン", signup: "会員登録", forgot: "パスワードの再設定", reset: "新しいパスワード" };
type Mode = keyof typeof titles;

export default function AuthForm({ mode, failed = false }: { mode: Mode; failed?: boolean }) {
  const { user } = useAccount();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(failed ? "認証リンクを確認できませんでした。もう一度手続きしてください。" : "");
  const [accepted, setAccepted] = useState(false);
  const policyRequired = mode === "signup";

  async function submit(event?: FormEvent, google = false) {
    event?.preventDefault();
    const client = accountBrowser();
    if (!client || busy || (policyRequired && !accepted)) return;
    setBusy(true);
    setMessage("");
    try {
      const callback = window.location.origin + "/auth/callback";
      if (google) {
        const { error } = await client.auth.signInWithOAuth({ provider: "google", options: { redirectTo: callback } });
        if (error) throw error;
      } else if (mode === "login") {
        const { error } = await client.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- Reload providers with the updated auth cookies.
        window.location.assign("/profile");
      } else if (mode === "signup") {
        const { data, error } = await client.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: callback } });
        if (error) throw error;
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- Reload providers with the updated auth cookies.
        if (data.session) window.location.assign("/profile");
        else setMessage("入力したアドレスに届く確認メールをご確認ください。");
      } else if (mode === "forgot") {
        const { error } = await client.auth.resetPasswordForEmail(email.trim(), { redirectTo: callback + "?flow=recovery" });
        if (error) throw error;
        setMessage("手続きが可能な場合は、入力したアドレスに再設定メールが届きます。");
      } else if (user) {
        const { error } = await client.auth.updateUser({ password });
        if (error) throw error;
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- Reload providers with the updated auth cookies.
        window.location.assign("/profile");
      }
    } catch {
      setMessage(google ? "Google認証を開始できませんでした。プロバイダー設定を確認してください。"
        : "手続きを完了できませんでした。入力内容、メール認証の状態、接続を確認してください。");
    } finally { setBusy(false); }
  }

  return <div className="content-shell account-page">
    <PageHeader title={titles[mode]} description="練習、休憩、読んだ論文を、同じアカウントで振り返る。" />
    {!configured ? <p role="status">この環境ではアカウント機能が未設定です。ゲストとして利用できます。</p> :
      mode === "reset" && !user ? <p>再設定メールのリンクを開いてから、新しいパスワードを入力してください。</p> :
      <form className="account-form" onSubmit={submit}>
        {mode !== "reset" && <label className="growth-field">メールアドレス<input required type="email" autoComplete="email"
          value={email} onChange={(event) => setEmail(event.target.value)} /></label>}
        {mode !== "forgot" && <label className="growth-field">パスワード<input required type="password"
          minLength={mode === "login" ? undefined : 8} autoComplete={mode === "login" ? "current-password" : "new-password"}
          value={password} onChange={(event) => setPassword(event.target.value)} /></label>}
        {policyRequired && <label className="account-check"><input required type="checkbox" checked={accepted}
          onChange={(event) => setAccepted(event.target.checked)} />利用規約とプライバシーポリシーを確認しました。</label>}
        <button className="bijoux-button" disabled={busy}>{mode === "forgot" ? "再設定メールを送る" : mode === "reset" ? "変更する" : titles[mode]}</button>
        {(mode === "login" || mode === "signup") && (googleEnabled
          ? <button type="button" className="bijoux-button secondary" disabled={busy || (policyRequired && !accepted)}
            onClick={() => submit(undefined, true)}>Googleで続ける</button>
          : <p className="science-kicker">Googleログインはプロバイダーの設定後に利用できます。</p>)}
      </form>}
    <p role="status">{message}</p>
    <nav className="growth-actions" aria-label="アカウントのリンク">
      {mode !== "login" && <Link href="/login" className="text-link">ログイン</Link>}
      {mode !== "signup" && <Link href="/signup" className="text-link">会員登録</Link>}
      {mode !== "forgot" && <Link href="/forgot-password" className="text-link">パスワードを忘れた場合</Link>}
      <Link href="/" className="text-link">ゲストとして使う</Link>
      <Link href="/privacy" className="text-link">プライバシーポリシー</Link>
      <Link href="/terms" className="text-link">利用規約</Link>
    </nav>
  </div>;
}
