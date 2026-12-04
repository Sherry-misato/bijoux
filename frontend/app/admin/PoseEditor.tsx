"use client";

import { useActionState, useState } from "react";
import type { Pose } from "../pause/poses";
import { operate } from "./actions";

const seed: Pose = { id: "", name: "", category: "stretch", difficulty: "入門", seated: true,
  seconds: 60, instructions: "", caution: "", image: null, articleIds: [] };

export default function PoseEditor({ pose }: { pose?: Pose }) {
  const [record, setRecord] = useState(pose ?? seed);
  const [image, setImage] = useState(pose?.image ?? { src: "", alt: "", source: "" });
  const [papers, setPapers] = useState(pose?.articleIds.join(", ") ?? "");
  const [status, submit, busy] = useActionState(operate, "");
  const set = <K extends keyof Pose,>(key: K, value: Pose[K]) =>
    setRecord((previous) => ({ ...previous, [key]: value }));
  return <form className="growth-list" action={submit}>
    <input type="hidden" name="action" value="pose" />
    <input type="hidden" name="content" value={JSON.stringify({ ...record, image: Object.values(image).some(Boolean) ? image : null,
      articleIds: papers.split(/[,\s]+/).filter(Boolean) })} />
    <div className="growth-two">
      <label className="growth-field">ポーズID<input value={record.id} onChange={(event) => set("id", event.target.value)}
        pattern="[a-z0-9\-]{1,64}" readOnly={Boolean(pose)} required /></label>
      <label className="growth-field">名称<input value={record.name} onChange={(event) => set("name", event.target.value)} maxLength={100} required /></label>
      <label className="growth-field">カテゴリー<select value={record.category} onChange={(event) => set("category", event.target.value as Pose["category"])}>
        <option value="yoga">ヨガ</option><option value="ballet">バレエ</option><option value="stretch">ストレッチ</option>
      </select></label>
      <label className="growth-field">難易度<select value={record.difficulty} onChange={(event) => set("difficulty", event.target.value as Pose["difficulty"])}>
        <option>入門</option><option>初級</option>
      </select></label>
      <label className="growth-field">所要時間（秒）<input type="number" min={10} max={600} value={record.seconds}
        onChange={(event) => set("seconds", Number(event.target.value))} required /></label>
      <label><input type="checkbox" checked={record.seated} onChange={(event) => set("seated", event.target.checked)} /> 座って実施できる</label>
    </div>
    <label className="growth-field">実践方法<textarea value={record.instructions} onChange={(event) => set("instructions", event.target.value)} maxLength={2000} required /></label>
    <label className="growth-field">安全上の注意<textarea value={record.caution} onChange={(event) => set("caution", event.target.value)} maxLength={1000} required /></label>
    <label className="growth-field">関連論文のPMID（カンマ区切り）<input value={papers} onChange={(event) => setPapers(event.target.value)} /></label>
    <fieldset className="growth-list"><legend>公開メディア（任意）</legend>
      <label className="growth-field">写真のHTTPS URL<input type="url" value={image.src} onChange={(event) => setImage({ ...image, src: event.target.value })} /></label>
      <label className="growth-field">写真の代替テキスト<input value={image.alt} onChange={(event) => setImage({ ...image, alt: event.target.value })} /></label>
      <label className="growth-field">写真の出典URL<input type="url" value={image.source} onChange={(event) => setImage({ ...image, source: event.target.value })} /></label>
      <label className="growth-field">動画のHTTPS URL<input type="url" value={record.video ?? ""} onChange={(event) => set("video", event.target.value || undefined)} /></label>
    </fieldset>
    <button className="bijoux-button" disabled={busy}>ポーズを保存</button>
    <p role="status">{status}</p>
  </form>;
}
