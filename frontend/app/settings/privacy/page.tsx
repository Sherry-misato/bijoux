"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import PageHeader from "../../components/PageHeader";
import { useAccount } from "../../account/AccountProvider";
import { accountBrowser } from "../../account/browser";
import { clearAccountCache, deviceEvent, deviceGet, deviceSet, exportAccountData, getConsent, importGuest, keys, setConsent } from "../../account/device";
import { uploadMedia } from "../../account/media";
import { clearAccountVideos, readVideo, writeVideo } from "../../growth/practice/videos";

export default function Page() {
  const { user, status, sync } = useAccount();
  const [consent, updateConsent] = useState({ records: false, health: false, research: false });
  const [moveHealth, setMoveHealth] = useState(false);
  const [moveVideos, setMoveVideos] = useState(false);
  const [message, setMessage] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const refresh = () => {
      try { updateConsent(getConsent()); }
      catch { setMessage("このブラウザーの保存領域を読み込めませんでした。"); }
    };
    refresh();
    if (new URLSearchParams(window.location.search).get("local_cleanup") === "1") {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- Read the cleanup result from the browser URL.
      setMessage("アカウントは削除されました。この端末の動画を消去できなかったため、ブラウザーのサイトデータから削除してください。");
    }
    window.addEventListener(deviceEvent, refresh);
    return () => window.removeEventListener(deviceEvent, refresh);
  }, []);

  function choose(next: typeof consent) {
    try { setConsent(next); setMessage("この端末の設定を保存しました。"); }
    catch { setMessage("設定を保存できませんでした。"); }
  }

  async function migrate() {
    if (!user || !consent.records || busy) return;
    setBusy(true);
    try {
      if (!await sync()) throw new Error("先にクラウドの記録を確認してください。ゲスト記録は保持しています。");
      const count = importGuest(moveHealth && consent.health);
      if (moveVideos) {
        const guest = JSON.parse(localStorage.getItem(keys.practice) ?? "[]") as { id: string }[];
        const local = JSON.parse(deviceGet(keys.practice) ?? "[]") as { id: string }[];
        const ids = new Set(local.map(({ id }) => id));
        for (const { id } of guest) {
          if (!ids.has(id) || await readVideo(id)) continue;
          const video = await readVideo(id, null);
          if (!video) continue;
          await uploadMedia(id, video, true);
          await writeVideo(id, video);
        }
      }
      const synced = await sync();
      setMessage(`${count}件のゲスト記録をコピーしました。${synced ? "同期が完了しました。" : "端末に保存しました。クラウド同期は未完了です。"}`);
    } catch (error) { setMessage(error instanceof Error ? error.message : "移行を完了できませんでした。"); }
    finally { setBusy(false); }
  }

  function download() {
    try {
      const url = URL.createObjectURL(new Blob([JSON.stringify(exportAccountData(), null, 2)], { type: "application/json" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = "bijoux-records.json";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch { setMessage("記録をエクスポートできませんでした。"); }
  }

  async function restoreJournal(file: File) {
    try {
      if (file.size > 3_000_000) throw new Error();
      const payload = JSON.parse(await file.text());
      const rows: unknown = Array.isArray(payload) ? payload : payload?.journal_entries;
      if (!Array.isArray(rows) || rows.length > 5000 || rows.some((row) => !row ||
        !Number.isSafeInteger(row.id) || row.id <= 0 || typeof row.date !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(row.date) || !Number.isFinite(Date.parse(row.date)) ||
        typeof row.content !== "string" || row.content.length > 100_000 ||
        typeof row.created_at !== "string" || !Number.isFinite(Date.parse(row.created_at)))) throw new Error();
      if (!window.confirm("ご本人の旧日記だけが含まれていることを確認し、この記録に取り込みますか？")) return;
      const existing = JSON.parse(deviceGet(keys.journal) ?? "[]") as { id: number }[];
      const ids = new Set(existing.map(({ id }) => id));
      const copies = [];
      for (const { id, date, content, created_at } of rows) {
        if (ids.has(id)) continue;
        ids.add(id);
        copies.push({ id, date, content, created_at });
      }
      if (copies.length) deviceSet(keys.journal, JSON.stringify([...copies, ...existing]));
      setMessage(`${copies.length}件の日記を取り込みました。`);
    } catch { setMessage("旧日記ファイルを読み込めませんでした。内容と形式を確認してください。"); }
  }

  async function deleteAccount(event: FormEvent) {
    event.preventDefault();
    if (!user || confirmation !== "削除" || busy) return;
    setBusy(true);
    try {
      const response = await fetch("/api/account/delete", {
        method: "POST", headers: { "Content-Type": "application/json", "x-bijoux-account": user.id },
        body: JSON.stringify({ confirmation }),
      });
      if (!response.ok) throw new Error();
      await accountBrowser()?.auth.signOut({ scope: "local" }).catch(() => undefined);
      const removed = await clearAccountVideos(user.id).then(() => true).catch(() => false);
      try { clearAccountCache(user.id); } catch { /* auth session has already ended */ }
      window.location.assign(removed ? "/" : "/settings/privacy?local_cleanup=1");
    } catch { setMessage("アカウントを削除できませんでした。設定や接続を確認してください。"); }
    finally { setBusy(false); }
  }

  return <div className="content-shell account-page">
    <PageHeader title="データとプライバシー" description="この端末で保存する記録と、クラウドに同期する記録を管理する。" />
    {user ? <>
      <section className="account-section">
        <h2>クラウド同期</h2>
        <label className="account-check"><input type="checkbox" checked={consent.records} disabled={busy}
          onChange={(event) => choose({ ...consent, records: event.target.checked })} />
          この端末の練習・AI分析・日記・目標・保存論文をクラウドと同期する</label>
        <label className="account-check"><input type="checkbox" checked={consent.health} disabled={!consent.records || busy}
          onChange={(event) => choose({ ...consent, health: event.target.checked })} />
          Pauseの実施履歴、推薦設定・履歴と、任意で入力した疲労感・集中力・気分・満足度も同期する</label>
        <button type="button" className="bijoux-button secondary" disabled={!consent.records || busy} onClick={() => void sync()}>今すぐ同期</button>
        {status && <p role="status">{status}</p>}
      </section>
      <section className="account-section">
        <h2>この端末のゲスト記録</h2>
        <p>ゲスト記録をこのアカウントにコピーします。同じIDの同期済み記録は維持します。元のゲスト記録はこの端末に残ります。</p>
        <label className="account-check"><input type="checkbox" checked={moveHealth} disabled={!consent.health || !consent.records || busy}
          onChange={(event) => setMoveHealth(event.target.checked)} />ゲスト時のPause・健康記録を含める</label>
        <label className="account-check"><input type="checkbox" checked={moveVideos} disabled={!consent.records || busy}
          onChange={(event) => setMoveVideos(event.target.checked)} />保存されたゲスト動画を非公開Storageにもアップロードする</label>
        <button type="button" className="bijoux-button secondary" disabled={!consent.records || busy} onClick={migrate}>同意してゲスト記録をコピー</button>
      </section>
    </> : <p>ゲストの記録はこの端末に保存されます。クラウド同期を利用するにはログインしてください。</p>}
    <section className="account-section">
      <h2>記録の管理</h2>
      <button type="button" className="bijoux-button secondary" onClick={download}>この端末の記録をJSONで出力</button>
      <p>動画は別の保存領域にあります。元ファイルはご自身で保管してください。</p>
      <label className="growth-field">ご本人の旧日記JSONを取り込む
        <input type="file" accept="application/json,.json" onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void restoreJournal(file);
        }} />
      </label>
      <div className="growth-actions">
        <Link href="/growth/practice" className="text-link">練習・動画の管理</Link>
        <Link href="/growth/pause" className="text-link">休憩記録の管理</Link>
        <Link href="/logs" className="text-link">日記の管理</Link>
        <Link href="/science/bookmarks" className="text-link">保存論文の管理</Link>
      </div>
    </section>
    <section className="account-section">
      <h2>研究利用</h2>
      <p>現在、記録の研究利用や提供は行っていません。この選択はこの端末に保存します。研究を開始する場合は用途を提示して個別に確認します。</p>
      <label className="account-check"><input type="checkbox" checked={consent.research}
        onChange={(event) => choose({ ...consent, research: event.target.checked })} />研究利用の案内を希望する</label>
    </section>
    {user && <form className="account-section account-form" onSubmit={deleteAccount}>
      <h2>アカウントを削除</h2>
      <p>アカウント、同期済みの記録、非公開クラウド動画が削除されます。必要な記録を先に出力してください。</p>
      <label className="growth-field">削除するには「削除」と入力<input value={confirmation} onChange={(event) => setConfirmation(event.target.value)} /></label>
      <button className="bijoux-button" disabled={busy || confirmation !== "削除"}>アカウントとクラウドデータを削除</button>
    </form>}
    <p role="status">{message}</p>
    <Link href="/privacy" className="text-link">プライバシーポリシー</Link>
  </div>;
}
