"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { clock, intervals, schedule, Settings, weekdays } from "./pause-data";
import { usePause } from "./PauseProvider";

export default function ReminderSettings() {
  const { state, ready } = usePause();
  if (!ready) return <p>休憩タイマーの設定を読み込んでいます。</p>;
  return <SettingsForm key={JSON.stringify(state.settings)} settings={state.settings} />;
}

function SettingsForm({ settings }: { settings: Settings }) {
  const { state, commit } = usePause();
  const [draft, setDraft] = useState(settings);
  const [message, setMessage] = useState("");
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">("unsupported");
  const dirty = JSON.stringify(draft) !== JSON.stringify(settings);
  const next = state.reminder;

  useEffect(() => {
    const check = () => setPermission(window.isSecureContext && "Notification" in window
      ? Notification.permission : "unsupported");
    check();
    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      window.removeEventListener("focus", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);

  function start(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft.days.length || draft.start >= draft.end) {
      setMessage("曜日を1つ以上選び、終了時刻を開始時刻より後にしてください。");
      return;
    }
    const saved = commit((previous) => ({ ...previous, settings: draft, reminder: schedule(draft) }));
    setMessage(saved ? "" : "タイマーの設定を保存できませんでした。");
  }

  async function toggleBrowserAlerts() {
    if (state.browserAlerts) {
      if (!commit((previous) => ({ ...previous, browserAlerts: false }))) setMessage("設定を保存できませんでした。");
      return;
    }
    if (!window.isSecureContext || !("Notification" in window)) {
      setMessage("この環境ではブラウザー通知を利用できません。サイト内のお知らせは利用できます。");
      return;
    }
    try {
      const result = await Notification.requestPermission();
      setPermission(result);
      if (result !== "granted") {
        setMessage("通知の許可を確認できませんでした。サイト内のお知らせは利用できます。");
        return;
      }
      const saved = commit((previous) => ({ ...previous, browserAlerts: true }));
      setMessage(saved ? "対応環境でブラウザー通知が有効になりました。" : "通知設定を保存できませんでした。");
    } catch {
      setMessage("ブラウザーの通知設定を確認できませんでした。");
    }
  }

  return (
    <section className="pause-surface" aria-labelledby="pause-settings">
      <h2 id="pause-settings">休憩タイマー</h2>
      <p className="pause-next" aria-live="polite">
        {next?.status === "due" ? "休憩の時間です。" : next ? "次の休憩： " + new Intl.DateTimeFormat("ja-JP", {
          month: "numeric", day: "numeric", weekday: "short", hour: "2-digit", minute: "2-digit",
        }).format(next.at) : "一時停止中"}
      </p>
      {next?.status === "scheduled" && <ReminderCountdown at={next.at} />}
      <form onSubmit={start} className="pause-form">
        <label>通知間隔
          <select value={draft.minutes} onChange={(event) => setDraft({
            ...draft, minutes: Number(event.target.value) as Settings["minutes"],
          })}>
            {intervals.map((minutes) => <option key={minutes} value={minutes}>{minutes} 分</option>)}
          </select>
        </label>
        <fieldset>
          <legend>通知する曜日</legend>
          <div className="pause-days">
            {weekdays.map((day, index) => (
              <label key={day}><input type="checkbox" checked={draft.days.includes(index)} onChange={(event) => {
                const days = event.target.checked ? [...draft.days, index].sort() : draft.days.filter((value) => value !== index);
                setDraft({ ...draft, days });
              }} />{day}</label>
            ))}
          </div>
        </fieldset>
        <div className="pause-pair">
          <label>開始時刻<input type="time" required value={draft.start} onChange={(event) => setDraft({ ...draft, start: event.target.value })} /></label>
          <label>終了時刻<input type="time" required value={draft.end} onChange={(event) => setDraft({ ...draft, end: event.target.value })} /></label>
        </div>
        <p className="pause-meta">端末の現地時刻で、同じ日付の開始・終了時刻を指定します。</p>
        <div className="pause-actions">
          <button className="bijoux-button" disabled={Boolean(next) && !dirty}>{next ? "設定を反映" : "タイマーを開始"}</button>
          {next && <button type="button" className="bijoux-button secondary" onClick={() => {
            const saved = commit((previous) => ({ ...previous, reminder: null }));
            setMessage(saved ? "" : "一時停止を保存できませんでした。");
          }}>一時停止</button>}
        </div>
      </form>
      {next && <div className="pause-actions pause-reminder-actions">
        <button type="button" className="bijoux-button secondary" onClick={() => {
          if (!commit((previous) => previous.reminder ? {
            ...previous, reminder: schedule(previous.settings, Math.max(Date.now(), previous.reminder.at), 15),
          } : previous)) setMessage("延期を保存できませんでした。");
        }}>15分延期</button>
        <button type="button" className="bijoux-button secondary" onClick={() => {
          if (!commit((previous) => previous.reminder ? {
            ...previous, reminder: schedule(previous.settings, Math.max(Date.now(), previous.reminder.at)),
          } : previous)) setMessage("スキップを保存できませんでした。");
        }}>今回をスキップ</button>
      </div>}
      <div className="pause-notification-options">
        <Link className="text-link" href="/settings/notifications">サイトを閉じている間の通知と端末を設定する</Link>
        <p>ブラウザーの通知許可 {({
          granted: "許可済み", denied: "ブロック中", default: "未設定", unsupported: "この環境では利用不可",
        })[permission]}</p>
        <button type="button" className="text-link"
          disabled={!state.browserAlerts && (permission === "unsupported" || permission === "denied")}
          onClick={toggleBrowserAlerts}>
          {state.browserAlerts ? "ブラウザー通知を無効にする" : "ブラウザー通知を許可する"}
        </button>
        {permission === "unsupported" && <p>この環境ではサイト内のお知らせを利用できます。</p>}
        {permission === "denied" && <p>通知を受け取るには、ブラウザーのサイト設定で許可してください。</p>}
        <p role="status">{message}</p>
        <details>
          <summary>通知が届く条件</summary>
          <p>サイトを開いている間、ページ内にお知らせを表示します。バックグラウンドや端末のスリープ中は遅れることがあります。</p>
          <p>ブラウザー通知には安全な接続（HTTPS または localhost）と許可が必要です。多くのモバイルブラウザーでは、この方式のシステム通知を利用できません。</p>
          <p>このタイマーはサイトを開いている間に使えます。閉じている間にも受け取るには、バックグラウンド通知のサーバー設定と端末登録が必要です。</p>
          <a href="https://developer.mozilla.org/en-US/docs/Web/API/Notifications_API">ブラウザー通知の仕様</a>
          {" · "}
          <a href="https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/">iOS・iPadOS の対応条件</a>
        </details>
      </div>
    </section>
  );
}

function ReminderCountdown({ at }: { at: number }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const timer = window.setInterval(tick, 1000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [at]);
  const seconds = Math.max(0, Math.ceil((at - now) / 1000));
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor(seconds / 3600) % 24;
  return <p className="pause-countdown" role="timer" aria-label="次の休憩までの残り時間">
    {days > 0 && days + "日 "}{String(hours).padStart(2, "0")}:{clock(seconds % 3600)}
  </p>;
}
