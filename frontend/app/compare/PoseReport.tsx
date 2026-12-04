"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { difference, joints, type Dimension } from "./pose-math";
import type { PoseFrame } from "./pose-engine";
import type { Timeline } from "./pose-series";
import { practiceKey, readLocal, updateLocal, type PracticeRecord } from "../growth/growth-data";
import { deviceEvent } from "../account/device";

const degree = (value: number | null | undefined) => value == null ? "測定不能" : value.toFixed(1) + "°";
const formatDate = new Intl.DateTimeFormat("ja-JP", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Tokyo" });

function readSaved(): PracticeRecord[] {
  return readLocal(practiceKey, []);
}

export default function PoseReport({ model, own, timeline, offset, expectedOwn, onSeek }: {
  model: PoseFrame | null; own: PoseFrame | null; timeline: Timeline | null;
  offset: number; expectedOwn?: number; onSeek: (time: number) => void;
}) {
  const [dimension, setDimension] = useState<Dimension>("2d");
  const [joint, setJoint] = useState(0);
  const [movement, setMovement] = useState("");
  const [notes, setNotes] = useState("");
  const [saved, setSaved] = useState<PracticeRecord[]>([]);
  const [message, setMessage] = useState("");
  const [savedSelection, setSavedSelection] = useState("");
  const reviewing = saved.find(({ id }) => id === savedSelection);
  const aligned = model && own && Math.abs(own.time - (expectedOwn ?? model.time + offset)) <= 0.2;
  const displayedTimeline = reviewing ? reviewing.timeline : timeline;

  useEffect(() => {
    const refresh = () => {
      try { setSaved(readSaved()); }
      catch { setMessage("保存済みの分析を読み込めませんでした。"); }
    };
    refresh();
    window.addEventListener(deviceEvent, refresh);
    return () => window.removeEventListener(deviceEvent, refresh);
  }, []);

  const series = displayedTimeline?.samples ?? [];
  const peak = series.reduce<{ time: number; gap: number } | null>((largest, sample) => {
    const gap = difference(sample.model[dimension][joint], sample.own[dimension][joint]);
    return gap !== null && (!largest || Math.abs(gap) > Math.abs(largest.gap)) ? { time: sample.time, gap } : largest;
  }, null);

  function save(event: FormEvent) {
    event.preventDefault();
    if (!movement.trim() || !(model || own || timeline)) return;
    const differences = (axis: Dimension) => joints.map((_, index) => aligned
      ? difference(model.angles[axis][index], own.angles[axis][index]) : null);
    const record: PracticeRecord = {
      id: crypto.randomUUID(), createdAt: new Date().toISOString(), movement: movement.trim(), notes: notes.trim(),
      syncOffset: offset,
      snapshot: { modelTime: model?.time, ownTime: own?.time, model: model?.angles, own: own?.angles,
        differences: { "2d": differences("2d"), "3d": differences("3d") } },
      timeline,
    };
    try {
      updateLocal<PracticeRecord[]>(practiceKey, [], (records) => [record, ...records]);
      setSaved(readSaved());
      setMessage("分析をこのブラウザーに保存しました。");
    } catch {
      setMessage("保存領域を利用できないか、空き容量が不足しています。");
    }
  }

  return (
    <section className="practice-section" aria-labelledby="practice-measurements">
      <h2 id="practice-measurements">関節角度</h2>
      <div className="practice-controls">
        <label>計測方式<select value={dimension} onChange={(event) => setDimension(event.target.value as Dimension)}>
          <option value="2d">2D（画面上の投影）</option><option value="3d">推定3D</option>
        </select></label>
        <label>グラフに表示する関節<select value={joint} onChange={(event) => setJoint(Number(event.target.value))}>
          {joints.map(({ label }, index) => <option value={index} key={label}>{label}</option>)}
        </select></label>
      </div>
      <p className="practice-note">差は自分 − お手本です。被写体の左右を使用し、反転は表示に適用します。推定3Dには撮影角度や遮蔽による誤差があります。ターンアウトや足先の細かな動きは正確に測定できません。</p>
      {!reviewing && model && own && !aligned && <p className="practice-note">解析フレームの時刻が離れています。停止して位置を合わせると角度差を確認できます。</p>}
      <table className="practice-table">
        <thead><tr><th scope="col">関節</th><th scope="col">お手本</th><th scope="col">自分</th><th scope="col">角度差</th></tr></thead>
        <tbody>{joints.map(({ label }, index) => {
          const left = reviewing ? reviewing.snapshot.model?.[dimension][index] : model?.angles[dimension][index];
          const right = reviewing ? reviewing.snapshot.own?.[dimension][index] : own?.angles[dimension][index];
          return <tr key={label}><th scope="row">{label}</th><td>{degree(left)}</td><td>{degree(right)}</td>
            <td>{degree(reviewing ? reviewing.snapshot.differences[dimension][index] : aligned ? difference(left, right) : null)}</td></tr>;
        })}</tbody>
      </table>
      {displayedTimeline && (
        <div className="practice-section">
          <h3>{joints[joint].label}の時系列</h3>
          <p className="practice-note">横軸はお手本の再生時刻（秒）、縦軸は角度（度）。{displayedTimeline.fps.toFixed(1)} 点/秒。実線がお手本、破線が自分です。</p>
          {displayedTimeline.mapping && <p className="practice-note">自分の角度は、その時点に対応する自分の動画位置から測定しています。</p>}
          <AngleChart timeline={displayedTimeline} dimension={dimension} joint={joint} />
          {peak ? <p>最大の角度差は {peak.time.toFixed(2)} 秒の {degree(peak.gap)}。
            {!reviewing && <button type="button" className="text-link" onClick={() => onSeek(peak.time)}>この位置へ移動</button>}
          </p> : <p>両方の動画で測定できた時点がありません。</p>}
        </div>
      )}
      <form className="practice-section practice-save" onSubmit={save}>
        <h3>分析を保存</h3>
        <label>動作名<input required maxLength={120} value={movement} onChange={(event) => setMovement(event.target.value)} /></label>
        <label>メモ<textarea rows={3} maxLength={2000} value={notes} onChange={(event) => setNotes(event.target.value)} /></label>
        <button className="bijoux-button" disabled={!(model || own || timeline)}>分析を保存する</button>
        <p role="status">{message}</p>
      </form>
      {saved.length > 0 && <label className="practice-saved">保存済みの分析
        <select value={savedSelection} onChange={(event) => setSavedSelection(event.target.value)}>
          <option value="">現在の分析</option>
          {saved.map(({ id, movement, createdAt }) => <option value={id} key={id}>{movement} ／ {formatDate.format(new Date(createdAt))}</option>)}
        </select>
      </label>}
      {reviewing && <p className="practice-note">{reviewing.notes || "メモなし"}</p>}
    </section>
  );
}

export function AngleChart({ timeline, dimension, joint }: { timeline: Timeline; dimension: Dimension; joint: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext("2d");
    if (!element || !context) return;
    const chart = element;
    const ctx = context;
    const start = timeline.samples[0].time;
    const end = Math.max(start + 1 / timeline.fps, timeline.samples.at(-1)!.time);
    const draw = () => {
      const w = chart.clientWidth, h = chart.clientHeight;
      const ratio = Math.min(2, devicePixelRatio);
      chart.width = w * ratio;
      chart.height = h * ratio;
      ctx.scale(ratio, ratio);
      ctx.font = "11px sans-serif";
      ctx.fillStyle = "#60333e";
      const x = (t: number) => 34 + (w - 58) * (t - start) / (end - start);
      const y = (value: number) => 12 + (h - 42) * (1 - value / 180);
      ctx.strokeStyle = "#cbb9b4";
      for (const value of [0, 45, 90, 135, 180]) {
        ctx.beginPath(); ctx.moveTo(34, y(value)); ctx.lineTo(w - 24, y(value)); ctx.stroke();
        ctx.fillText(String(value), 3, y(value) + 4);
      }
      for (let index = 0; index <= 4; index++) {
        const time = start + (end - start) * index / 4;
        ctx.fillText(time.toFixed(1), x(time) - 12, h - 8);
      }
      for (const side of ["model", "own"] as const) {
        ctx.strokeStyle = side === "model" ? "#60333e" : "#405c61";
        ctx.fillStyle = ctx.strokeStyle;
        ctx.lineWidth = 2;
        ctx.setLineDash(side === "own" ? [5, 4] : []);
        ctx.beginPath();
        let connected = false;
        for (const sample of timeline.samples) {
          const value = sample[side][dimension][joint];
          if (value == null) { connected = false; continue; }
          if (connected) ctx.lineTo(x(sample.time), y(value));
          else { ctx.moveTo(x(sample.time), y(value)); ctx.fillRect(x(sample.time) - 1, y(value) - 1, 2, 2); }
          connected = true;
        }
        ctx.stroke();
      }
    };
    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(chart);
    return () => observer.disconnect();
  }, [timeline, dimension, joint]);

  return <canvas ref={canvas} className="practice-chart" role="img" aria-label={joints[joint].label + "の関節角度を比較した時系列グラフ"} />;
}
