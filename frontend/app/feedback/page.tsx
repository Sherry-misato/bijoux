"use client";

import { useState } from "react";
import Link from "next/link";
import { accountBrowser } from "../account/browser";
import PageHeader from "../components/PageHeader";
import { ActivityControls } from "../operations/Activity";

const ratings = {
  overall: "サイト全体", design: "デザイン", usability: "操作性", practice: "Practice",
  pause: "Pause", science: "Science", growth: "Growth", dictionary: "パ辞書",
};

export default function Feedback() {
  const [status, setStatus] = useState("");
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  return <div className="content-shell account-page">
    <PageHeader title="フィードバック" description="bijouxを使った感想や、困ったことをお聞かせください。" />
    <form className="account-section growth-list" onSubmit={async (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const fields = new FormData(form);
      setBusy(true);
      try {
        const message = String(fields.get("message")).trim();
        if (fields.get("kind") === "bug" && !message) {
          setStatus("不具合の内容をコメントに入力してください。");
          return;
        }
        const answers = Object.fromEntries([...Object.keys(ratings), "purpose", "returning"].flatMap((key) => {
          const value = fields.get(key);
          return value ? [[key, value]] : [];
        }));
        if (!Object.keys(answers).length && !message) {
          setStatus("評価またはコメントを入力してください。");
          return;
        }
        const response = await accountBrowser()?.rpc("bijoux_feedback", {
          kind: fields.get("kind"), answers, message,
        });
        if (!response || response.error || typeof response.data !== "string") throw Error();
        setToken(response.data);
        form.reset();
        setStatus("送信しました。後で削除する場合に備え、削除コードを保管してください。");
      } catch { setStatus("送信できませんでした。入力を保持しています。"); }
      finally { setBusy(false); }
    }}>
      <p>ログイン不要で匿名で送信できます。お名前、連絡先、健康情報、動画URLは入力しないでください。</p>
      <label className="growth-field">種類<select name="kind"><option value="feedback">感想・改善要望</option><option value="bug">不具合報告</option></select></label>
      <div className="growth-two">{Object.entries(ratings).map(([name, label]) => <label className="growth-field" key={name}>{label}
        <select name={name}><option value="">未評価</option>{[1,2,3,4,5].map((n) => <option key={n} value={n}>{n}</option>)}</select>
      </label>)}</div>
      <p>1は不満、5は満足です。</p>
      <label className="growth-field">利用目的<select name="purpose"><option value="">未回答</option>{["練習・学習","作業中の休憩","研究情報を読む","記録を振り返る","その他"].map((v) => <option key={v}>{v}</option>)}</select></label>
      <label className="growth-field">使い続けたいですか<select name="returning"><option value="">未回答</option><option>はい</option><option>未定</option><option>いいえ</option></select></label>
      <label className="growth-field">コメント<textarea name="message" rows={5} maxLength={2000} /></label>
      <button className="bijoux-button" disabled={busy}>送信する</button>
    </form>
    <form className="account-section growth-list" onSubmit={async (event) => {
      event.preventDefault();
      setBusy(true);
      try {
        const response = await accountBrowser()?.rpc("bijoux_remove_feedback", { token: token.trim() });
        if (!response || response.error) throw Error();
        setToken("");
        setStatus("削除処理を受け付けました。");
      } catch { setStatus("削除できませんでした。コードをご確認ください。"); }
      finally { setBusy(false); }
    }}>
      <h2>送信した内容を削除する</h2>
      <label className="growth-field">削除コード<input required value={token} onChange={(event) => setToken(event.target.value)} autoComplete="off" /></label>
      <button className="bijoux-button secondary" disabled={busy}>削除する</button>
    </form>
    <p role="status">{status}</p>
    <ActivityControls />
    <Link className="text-link" href="/privacy">プライバシーポリシー</Link>
  </div>;
}
