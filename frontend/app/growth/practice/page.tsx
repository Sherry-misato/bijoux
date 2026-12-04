"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import PageHeader from "../../components/PageHeader";
import { AngleChart } from "../../compare/PoseReport";
import { difference, joints, type Dimension } from "../../compare/pose-math";
import "../../compare/practice.css";
import { localDate } from "../../lib/localDate";
import { GrowthNav } from "../GrowthDashboard";
import { downloadCsv, type PracticeRecord } from "../growth-data";
import { useGrowth } from "../useGrowth";
import { deleteVideo, readVideo, writeVideo } from "./videos";
import { useAccount } from "../../account/AccountProvider";
import { openMedia, removeMedia, uploadMedia } from "../../account/media";

const fields = {
  movement: "動作名", conditions: "撮影条件（位置・向き・距離など）", phase: "計測局面（例：プリエの最下点）",
  teacher: "先生からのアドバイス", reflection: "自身の反省点", nextGoal: "次回の目標", notes: "メモ",
} as const;

export default function Page() {
  const growth = useGrowth();
  const { user } = useAccount();
  const [filter, setFilter] = useState("");
  const [edit, setEdit] = useState<PracticeRecord | null>(null);
  const [selected, setSelected] = useState("");
  const [past, setPast] = useState("");
  const [dimension, setDimension] = useState<Dimension>("2d");
  const [joint, setJoint] = useState(0);
  const [message, setMessage] = useState("");
  const records = growth.practice.filter((item) => !filter || item.movement === filter)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const current = records.find((item) => item.id === selected);
  const matching = current?.conditions?.trim() && current.phase?.trim() ? records.filter((item) =>
    item.movement === current.movement && item.conditions?.trim() === current.conditions?.trim() && item.phase?.trim() === current.phase?.trim()) : [];
  const earlier = matching.filter((item) => current && item.createdAt < current.createdAt);
  const previous = earlier.find((item) => item.id === past);

  function exportRecords() {
    downloadCsv("bijoux-practice", [
      ["記録ID", "分析日時", "動作", "練習時間（分）", "撮影条件", "計測局面", "助言", "反省点", "次の目標", "メモ"],
      ...records.map((item) => [item.id, item.createdAt, item.movement, item.minutes, item.conditions, item.phase, item.teacher, item.reflection, item.nextGoal, item.notes]),
    ]);
  }

  return <div className="content-shell growth-page">
    <PageHeader title="練習履歴・フォーム分析" description="同じ動作や計測局面の記録を振り返り、次の練習につなげる。" />
    <GrowthNav />
    {(growth.error || message) && <p role="status">{message || "この端末の記録を読み込み、または保存できませんでした。"}</p>}
    <div className="growth-actions">
      <Link href="/compare" className="bijoux-button">動画比較・フォーム分析へ</Link>
      <button type="button" className="bijoux-button secondary" onClick={() => setEdit({
        id: "", createdAt: new Date().toISOString(), movement: "", notes: "", syncOffset: 0,
        snapshot: { differences: { "2d": joints.map(() => null), "3d": joints.map(() => null) } }, timeline: null,
      })}>練習を記録する</button>
      {records.length > 0 && <button type="button" className="bijoux-button secondary" onClick={exportRecords}>練習記録をCSV出力</button>}
    </div>
    {edit && <form className="growth-section growth-edit" onSubmit={(event) => {
      event.preventDefault();
      const movement = edit.movement.trim();
      if (!movement) return;
      const entry = { ...edit, movement, id: edit.id || Date.now().toString(36) + Math.random().toString(36).slice(2) };
      if (growth.changePractice((items) => edit.id ? items.map((item) => item.id === entry.id ? entry : item) : [entry, ...items])) {
        setFilter(movement);
        setSelected(entry.id);
        setPast("");
        setEdit(null);
      }
    }}>
      <h2>{edit.id ? "練習記録を編集" : "練習を記録"}</h2>
      <div className="growth-two">
        <label className="growth-field">練習時間（分・任意）<input type="number" min="1" max="1440" value={edit.minutes ?? ""}
          onChange={(event) => setEdit({ ...edit, minutes: event.target.value === "" ? undefined : event.target.valueAsNumber })} /></label>
        {Object.entries(fields).map(([name, label]) => {
          const key = name as keyof typeof fields;
          return <label className="growth-field" key={name}>{label}
            {["teacher", "reflection", "nextGoal", "notes"].includes(name)
              ? <textarea rows={2} maxLength={2000} value={edit[key] ?? ""} onChange={(event) => setEdit({ ...edit, [key]: event.target.value })} />
              : <input required={name === "movement"} maxLength={120} value={edit[key] ?? ""} onChange={(event) => setEdit({ ...edit, [key]: event.target.value })} />}
          </label>;
        })}
      </div>
      <div className="growth-actions"><button className="bijoux-button">保存する</button>
        <button type="button" className="text-link" onClick={() => setEdit(null)}>キャンセル</button></div>
    </form>}
    <section className="growth-section">
      <h2>動作別の履歴</h2>
      <label className="growth-field">動作で絞り込む<select value={filter} onChange={(event) => { setFilter(event.target.value); setSelected(""); setPast(""); }}>
        <option value="">すべて</option>
        {[...new Set(growth.practice.map((item) => item.movement))].sort().map((name) => <option key={name}>{name}</option>)}
      </select></label>
      {!growth.ready ? <p>読み込み中です。</p> : !records.length ? <p>練習やフォーム分析の記録がありません。</p> :
        <ul className="growth-list">{records.map((item) => <li key={item.id}>
          <strong>{item.movement} · {localDate(new Date(item.createdAt))}</strong>
          <div className="growth-actions">
            <button type="button" className="text-link" onClick={() => { setSelected(item.id); setPast(""); }}>詳細を見る</button>
            <button type="button" className="text-link" onClick={() => setEdit(item)}>編集</button>
            <button type="button" className="text-link" onClick={async () => {
              if (!window.confirm("この練習記録と関連動画を削除しますか？")) return;
              if (user) {
                try { await removeMedia(item.id); }
                catch { setMessage("クラウド上の動画を確認・削除できませんでした。練習記録は保持しています。"); return; }
              }
              if (!growth.changePractice((entries) => entries.filter(({ id }) => id !== item.id))) return;
              if (edit?.id === item.id) setEdit(null);
              try { await deleteVideo(item.id); }
              catch { setMessage("記録は削除されましたが、動画の保存領域にアクセスできませんでした。"); }
            }}>削除</button>
          </div>
        </li>)}</ul>}
    </section>
    {current && <section className="growth-section">
      <h2>{current.movement}の記録</h2>
      <dl className="growth-list">{Object.entries(fields).filter(([key]) => key !== "movement").map(([key, label]) =>
        <div key={key}><dt>{label}</dt><dd>{current[key as keyof typeof fields] || "未記入"}</dd></div>)}</dl>
      <StoredVideo key={current.id} id={current.id} title="選択中の動画" editable />
      <div className="growth-actions">
        <label className="growth-field">計測方式<select value={dimension} onChange={(event) => setDimension(event.target.value as Dimension)}>
          <option value="2d">2D</option><option value="3d">推定3D</option>
        </select></label>
        <label className="growth-field">関節<select value={joint} onChange={(event) => setJoint(Number(event.target.value))}>
          {joints.map((entry, index) => <option key={entry.label} value={index}>{entry.label}</option>)}
        </select></label>
      </div>
      {current.timeline?.samples.length ? <>
        <h3>関節角度の時系列</h3><p className="science-kicker">横軸は秒、縦軸は度。実線はお手本、破線は自分。</p>
        <AngleChart timeline={current.timeline} dimension={dimension} joint={joint} />
        <button type="button" className="bijoux-button secondary" onClick={() => downloadCsv("bijoux-angles", [
          ["記録ID", "お手本時刻（秒）", "自分の時刻（秒）", "関節", "計測方式", "お手本（度）", "自分（度）", "差（度）"],
          ...current.timeline!.samples.flatMap((sample) => joints.flatMap(({ label }, index) => (["2d", "3d"] as const).map((axis) => [
            current.id, sample.time, sample.time + current.timeline!.offset, label, axis,
            sample.model[axis][index], sample.own[axis][index], difference(sample.model[axis][index], sample.own[axis][index]),
          ]))),
        ])}>時系列をCSV出力</button>
      </> : <p>時系列の分析結果はありません。</p>}
      <h3>お手本との角度差の推移</h3>
      <p className="science-kicker">動作名・撮影条件・計測局面をそろえて記録した結果を表示します。お手本や撮影条件が実際に一致することを確認してください。</p>
      {matching.length ? <ul className="growth-list">{[...matching].reverse().map((item) => {
        const gap = item.snapshot.differences[dimension][joint];
        return <li key={item.id}>
          <p>{localDate(new Date(item.createdAt))} · {gap == null ? "未測定" : gap.toFixed(1) + "°"}</p>
          {gap != null && <div className="growth-gap" aria-hidden="true"><span style={{
            left: (50 + Math.min(0, gap) / 3.6) + "%", width: Math.abs(gap) / 3.6 + "%",
          }} /></div>}
        </li>;
      })}</ul> : <p>比較には撮影条件と計測局面を記入してください。</p>}
      <h3>過去と現在の動画</h3>
      {earlier.length ? <label className="growth-field">過去の記録を選んで比較<select value={past} onChange={(event) => setPast(event.target.value)}>
        <option value="">選択してください</option>
        {earlier.map((item) => <option key={item.id} value={item.id}>{localDate(new Date(item.createdAt))} · {new Date(item.createdAt).toLocaleTimeString("ja-JP")}</option>)}
      </select></label> : <p>同じ条件で比較できる過去の記録はありません。</p>}
      {previous && <div className="growth-two">
        <StoredVideo key={previous.id} id={previous.id} title="過去" />
        <StoredVideo key={current.id + "-comparison"} id={current.id} title="現在" />
      </div>}
    </section>}
  </div>;
}

function StoredVideo({ id, title, editable = false }: { id: string; title: string; editable?: boolean }) {
  const { user } = useAccount();
  const [url, setUrl] = useState("");
  const [remoteUrl, setRemoteUrl] = useState("");
  const [revision, setRevision] = useState(0);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    function refresh(event: Event) {
      if ((event as CustomEvent<string>).detail === id) setRevision((value) => value + 1);
    }
    window.addEventListener("bijoux-practice-video", refresh);
    return () => window.removeEventListener("bijoux-practice-video", refresh);
  }, [id]);
  useEffect(() => {
    let active = true;
    let objectUrl = "";
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Clear the previous video while IndexedDB loads the new selection.
    setUrl("");
    readVideo(id).then((file) => {
      if (active && file) { objectUrl = URL.createObjectURL(file); setUrl(objectUrl); }
    }).catch(() => { if (active) setMessage("この端末の動画を読み込めませんでした。"); });
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [id, revision]);
  async function update(action: () => Promise<unknown>) {
    setBusy(true);
    try {
      await action();
      window.dispatchEvent(new CustomEvent("bijoux-practice-video", { detail: id }));
      setMessage("");
    }
    catch { setMessage("動画を変更できませんでした。ブラウザーの空き容量を確認してください。"); }
    finally { setBusy(false); }
  }
  return <div>
    <h3>{title}</h3>
    {url || remoteUrl ? <video className="growth-video" src={url || remoteUrl} controls playsInline preload="metadata" /> : <p>この端末に動画はありません。</p>}
    {user && <div className="growth-actions">
      <button type="button" className="text-link" disabled={busy} onClick={() => {
        void update(async () => { setRemoteUrl(await openMedia(id)); });
      }}>クラウド動画を開く</button>
      {editable && url && <button type="button" className="text-link" disabled={busy} onClick={() => {
        if (window.confirm("この動画を非公開のクラウド領域にアップロードしますか？")) {
          void update(async () => { const file = await readVideo(id); if (file) await uploadMedia(id, file); });
        }
      }}>この動画をクラウドに保存</button>}
      {editable && <button type="button" className="text-link" disabled={busy} onClick={() => {
        if (window.confirm("クラウドの動画を削除しますか？")) void update(async () => { await removeMedia(id); setRemoteUrl(""); });
      }}>クラウド動画を削除</button>}
    </div>}
    {editable && <>
      <label className="growth-field">比較用動画をこの端末に保存<input type="file" accept="video/*" disabled={busy}
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file && file.type.startsWith("video/")) void update(() => writeVideo(id, file));
          else if (file) setMessage("動画ファイルを選択してください。");
        }} /></label>
      {url && <button type="button" className="text-link" disabled={busy} onClick={() => {
        if (window.confirm("この端末に保存した動画を削除しますか？")) void update(() => deleteVideo(id));
      }}>動画を削除</button>}
    </>}
    {message && <p role="status">{message}</p>}
  </div>;
}
