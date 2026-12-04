"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { useAccount } from "../account/AccountProvider";
import { intervals, lessons, weekdays } from "../pause/pause-data";
import { usePause } from "../pause/PauseProvider";
import { deviceId, notificationRequest, registerDevice, supportsPush, unregisterDevice } from "./push-client";
import { pushCategories, pushDefaults, validUuid, type PushSettings } from "./push-types";

type Device = { device_id: string; label: string; updated_at: string };
type Job = { id: string; device_id: string; scheduled_at: string; state: string; kind: string };
type Snapshot = { ready: boolean; database?: boolean; publicKey?: string; cronReady?: boolean; checkedAt?: string;
  settings?: PushSettings | null; devices?: Device[]; jobs?: Job[] };

const outcomes: Record<string, string> = {
  accepted: "配信サービスが受け付けました", pending: "送信待ち", sending: "送信処理中",
  failed: "送信に失敗", expired: "期限切れ", cancelled: "設定変更などで送信を中止",
};

export default function CloudNotifications({ notice, compact = false }: { notice?: string; compact?: boolean }) {
  const { user } = useAccount();
  const pause = usePause();
  const [snapshot, setSnapshot] = useState<Snapshot>();
  const [settings, setSettings] = useState<PushSettings>(pushDefaults);
  const [permission, setPermission] = useState("確認中");
  const [supported, setSupported] = useState(false);
  const [label, setLabel] = useState("この端末");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [localDevice, setLocalDevice] = useState<string | null>(null);
  const [now, setNow] = useState(0);
  const owner = user?.id;

  function show(data: Snapshot) {
    setSnapshot(data);
    setSettings(data.settings ? { ...data.settings, starts: data.settings.starts.slice(0, 5), ends: data.settings.ends.slice(0, 5) }
      : { ...pushDefaults, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || pushDefaults.timezone });
    setNow(Date.now());
  }

  useEffect(() => {
    const check = () => {
      setSupported(supportsPush());
      setPermission(supportsPush() ? Notification.permission : "unsupported");
      try { setLocalDevice(owner ? deviceId(owner) : null); } catch { setLocalDevice(null); }
      setNow(Date.now());
    };
    check();
    window.addEventListener("focus", check);
    return () => window.removeEventListener("focus", check);
  }, [owner]);

  useEffect(() => {
    if (!owner) return;
    let live = true;
    notificationRequest(owner).then((data: Snapshot) => { if (live) show(data); })
      .catch(() => { if (live) setError("通知設定を取得できませんでした。"); });
    return () => { live = false; };
  }, [owner]);

  async function act(action: () => Promise<unknown>, success: string) {
    if (!owner || busy) return;
    setBusy(true); setError(""); setNote("");
    try {
      await action();
      show(await notificationRequest(owner));
      setLocalDevice(deviceId(owner));
      setNote(success);
    } catch (problem) {
      const code = problem instanceof Error ? problem.message : "";
      setError(code === "denied" || code === "default" ? "通知の許可がありません。ブラウザーのサイト設定を確認してください。"
        : code === "429" ? "テスト通知は90秒に1回までです。この端末の登録も確認してください。"
        : code === "409" ? "予定が変更済みか、端末の登録上限に達しています。設定を確認してください。"
        : "通知の操作を完了できませんでした。接続と設定を確認して再試行してください。");
    } finally {
      if (supportsPush()) setPermission(Notification.permission);
      setBusy(false);
    }
  }

  function save(event: FormEvent) {
    event.preventDefault();
    if (!owner) return;
    if (!settings.weekdays.length || settings.starts >= settings.ends) {
      setError("曜日を選び、終了時刻を開始時刻より後にしてください。"); return;
    }
    void act(() => notificationRequest(owner, { action: "settings", settings }), "通知設定を保存しました。");
  }

  const cronSeen = snapshot?.cronReady && snapshot.checkedAt && now - Date.parse(snapshot.checkedAt) < 180_000;
  const currentRegistered = Boolean(snapshot?.devices?.some(({ device_id }) => device_id === localDevice));
  const adjustable = Boolean(snapshot?.settings?.enabled && !snapshot.settings.paused && snapshot.settings.next_at);
  const occurrence = validUuid(notice) ? notice : null;

  return <section className={compact ? "pause-surface" : "account-section"} id="pause-push-actions">
    <h2>{compact ? "バックグラウンド通知の調整" : "バックグラウンド通知"}</h2>
    {!owner ? <p>通知を受け取る端末を登録するには、<Link href="/login" className="text-link">ログイン</Link>してください。</p>
      : !snapshot?.ready ? <p role="status">{snapshot ? (snapshot.database === false ? "通知用のデータベース設定を確認できません。" :
        "この環境ではバックグラウンド通知のサーバー設定が未完了です。") :
        error ? "通知の利用可否を確認できません。" : "通知設定を確認しています。"}</p>
      : <>
        <p>{cronSeen ? "定期処理の実行を確認しました。端末への受信はテスト通知で確認できます。"
          : "定期処理の稼働を確認できていません。自動通知の到着は未確認です。"}</p>
        {snapshot.checkedAt && <p className="pause-meta">定期処理の最終確認 <time dateTime={snapshot.checkedAt}>
          {new Date(snapshot.checkedAt).toLocaleString("ja-JP")}
        </time></p>}
        {snapshot.settings?.next_at && <p>次回予定 <time dateTime={snapshot.settings.next_at}>
          {new Intl.DateTimeFormat("ja-JP", { dateStyle: "medium", timeStyle: "short", timeZone: snapshot.settings.timezone })
            .format(new Date(snapshot.settings.next_at))}
        </time>（{snapshot.settings.timezone}）</p>}
        {adjustable && <div className="growth-actions">
          {[5, 15, 30, 0].map((delay) => <button key={delay} type="button" className="bijoux-button secondary" disabled={busy}
            onClick={() => void act(() => notificationRequest(owner, { action: "adjust", delay, job: occurrence }),
              delay ? "再通知の予定を更新しました。" : "今回の通知をスキップしました。")}>
            {delay ? (occurrence ? `${delay}分後に再通知` : `次回を${delay}分延期`) : "今回をスキップ"}
          </button>)}
        </div>}
        {!compact && <>
          <form onSubmit={save} className="account-form">
            <label className="account-check"><input type="checkbox" checked={settings.enabled} onChange={(e) =>
              setSettings({ ...settings, enabled: e.target.checked })} />定期通知を有効にする</label>
            <label className="account-check"><input type="checkbox" checked={settings.paused} onChange={(e) =>
              setSettings({ ...settings, paused: e.target.checked })} />一時停止する</label>
            <div className="growth-two">
              <label className="growth-field">通知間隔<select value={settings.interval_minutes} onChange={(e) =>
                setSettings({ ...settings, interval_minutes: Number(e.target.value) })}>
                {intervals.map((value) => <option key={value} value={value}>{value}分</option>)}
              </select></label>
              <label className="growth-field">タイムゾーン<input required maxLength={80} list="push-timezones" value={settings.timezone}
                onChange={(e) => setSettings({ ...settings, timezone: e.target.value })} />
                <datalist id="push-timezones">{["Asia/Tokyo", "Asia/Singapore", "Europe/London", "America/New_York", "America/Los_Angeles", "UTC"]
                  .map((zone) => <option key={zone} value={zone} />)}</datalist>
              </label>
              <label className="growth-field">開始時刻<input type="time" required value={settings.starts}
                onChange={(e) => setSettings({ ...settings, starts: e.target.value })} /></label>
              <label className="growth-field">終了時刻<input type="time" required value={settings.ends}
                onChange={(e) => setSettings({ ...settings, ends: e.target.value })} /></label>
            </div>
            <fieldset><legend>通知する曜日</legend><div className="pause-days">{weekdays.map((day, index) =>
              <label key={day}><input type="checkbox" checked={settings.weekdays.includes(index)} onChange={(e) => setSettings({ ...settings,
                weekdays: e.target.checked ? [...settings.weekdays, index] : settings.weekdays.filter((item) => item !== index),
              })} />{day}</label>)}</div></fieldset>
            <label className="growth-field">運動カテゴリー<select value={settings.category} onChange={(e) =>
              setSettings({ ...settings, category: e.target.value as PushSettings["category"] })}>
              {pushCategories.map((value) => <option key={value} value={value}>{lessons[value].label}</option>)}
            </select></label>
            <label className="account-check"><input type="checkbox" checked={settings.personalized} onChange={(e) =>
              setSettings({ ...settings, personalized: e.target.checked })} />通知から個別のおすすめを開く</label>
            <p className="pause-meta">設定した時刻と曜日に従います。通知本文に健康状態や自己評価は表示しません。</p>
            <button className="bijoux-button" disabled={busy}>通知設定を保存</button>
          </form>
          <section className="account-section">
            <h3>通知を受け取る端末</h3>
            <p>このブラウザーの通知許可 {({ granted: "許可済み", denied: "ブロック中", default: "未設定",
              unsupported: "利用できない環境", 確認中: "確認中" })[permission]}</p>
            <div className="growth-actions">
              <label className="growth-field">端末名<input maxLength={60} value={label} onChange={(e) => setLabel(e.target.value)} /></label>
              <button type="button" className="bijoux-button" disabled={busy || !supported || !label.trim()} onClick={() =>
                void act(async () => {
                  await registerDevice(owner, snapshot.publicKey!, label.trim());
                  pause.commit((previous) => previous.browserAlerts ? { ...previous, browserAlerts: false } : previous);
                }, "この端末を登録しました。テスト通知で受信をご確認ください。")}>この端末の通知を許可して登録</button>
              <button type="button" className="bijoux-button secondary" disabled={!currentRegistered || busy || permission !== "granted"} onClick={() =>
                void act(() => notificationRequest(owner, { action: "test", deviceId: localDevice }),
                  "配信サービスがテスト通知を受け付けました。端末に届いたか確認してください。")}>テスト通知を送る</button>
            </div>
            {snapshot.devices?.length ? <ul className="growth-list">{snapshot.devices.map((device) =>
              <li key={device.device_id}>{device.label}{device.device_id === localDevice && "（この端末）"}{" "}
                <button type="button" className="text-link" disabled={busy} onClick={() =>
                  void act(() => unregisterDevice(owner, device.device_id), "端末の登録を解除しました。")}>登録を解除</button></li>)}</ul>
              : <p>登録された端末はありません。</p>}
          </section>
          {Boolean(snapshot.jobs?.length) && <details className="account-section"><summary>最近の送信結果</summary>
            <ul className="growth-list">{snapshot.jobs?.map((job) => <li key={job.id}>
              {new Date(job.scheduled_at).toLocaleString("ja-JP")} · {job.kind === "test" ? "テスト" : "定期"} · {outcomes[job.state] ?? job.state}
            </li>)}</ul>
          </details>}
        </>}
      </>}
    {error && <p role="alert">{error}</p>}
    {note && <p role="status">{note}</p>}
    {compact ? <Link href="/settings/notifications" className="text-link">通知と端末の設定</Link> :
      <details className="account-section"><summary>iPhone・iPadで受け取る</summary>
        <p>iOS・iPadOS 16.4以降で、共有メニューの「ホーム画面に追加」を選びます。追加したbijouxをホーム画面から開き、このページで通知を許可してください。</p>
        <p>対応環境でも、OSの集中モード・通知設定やネットワークの状態で配信が遅れることがあります。</p>
      </details>}
  </section>;
}
