"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import dynamic from "next/dynamic";
import PageHeader from "../components/PageHeader";
import PoseLayer from "./PoseLayer";
import { loadPoseEngine, type PoseEngine, type PoseFrame } from "./pose-engine";
import { analyzeSeries, sampleMotion, type Timeline } from "./pose-series";
import { clamp, detectMotion, length, limits, linearMap, mapTime, trimRange, warp,
  type Detection, type Mode, type Pair, type Range } from "./sync-math";
import TrimEditor from "./TrimEditor";
import { positionVideo } from "./media-seek";
import { deviceGet, deviceSet } from "../account/device";
import "./practice.css";

const styles = { model: "#fff0cf", own: "#e99bb0" };
const PoseReport = dynamic(() => import("./PoseReport"), {
  loading: () => <p className="practice-note" role="status">関節角度の画面を読み込んでいます。</p>,
});

type Clip = { url: string; key: string };
const modeLabels: Record<Mode, string> = {
  normal: "通常比較", manual: "手動同期", onset: "AI開始同期", equal: "等時間同期", dtw: "AI動作同期（DTW）",
};
const sideLabels = ["お手本", "自分"] as const;

function useClip() {
  const [clip, setClip] = useState<Clip | null>(null);
  const url = clip?.url;
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  function choose(file?: File) {
    if (file) setClip({ url: URL.createObjectURL(file),
      key: "bijoux-clip-trim:" + JSON.stringify([file.name, file.size, file.lastModified]) });
  }
  return { clip, choose };
}

export default function ComparePage() {
  const model = useClip();
  const own = useClip();
  const drafts = useRef(new Map<string, Range>());
  return (
    <div className="content-shell practice-page">
      <PageHeader title="動画比較" description="お手本と自分の動画を見比べ、骨格と関節角度の変化を確認できます。" />
      <div className="practice-grid">
        <label>お手本動画<input type="file" accept="video/*" onChange={(event) => model.choose(event.target.files?.[0])} /></label>
        <label>自分の動画<input type="file" accept="video/*" onChange={(event) => own.choose(event.target.files?.[0])} /></label>
      </div>
      <Comparison key={(model.clip?.url ?? "") + "|" + (own.clip?.url ?? "")}
        clips={[model.clip, own.clip]} drafts={drafts} />
    </div>
  );
}

function Comparison({ clips, drafts }: { clips: [Clip | null, Clip | null]; drafts: RefObject<Map<string, Range>> }) {
  const [modelUrl, ownUrl] = clips.map((clip) => clip?.url);
  const previewModel = useRef<HTMLVideoElement>(null);
  const previewOwn = useRef<HTMLVideoElement>(null);
  const overlayModel = useRef<HTMLVideoElement>(null);
  const overlayOwn = useRef<HTMLVideoElement>(null);
  const [opacity, setOpacity] = useState(50);
  const [blend, setBlend] = useState<"normal" | "difference">("normal");
  const [mirrored, setMirrored] = useState(false);
  const [skeleton, setSkeleton] = useState(true);
  const [sideBySide, setSideBySide] = useState(false);
  const [rate, setRate] = useState(1);
  const [offset, setOffset] = useState(0);
  const [mode, setMode] = useState<Mode>("normal");
  const [base, setBase] = useState<"model" | "own">("model");
  const [individual, setIndividual] = useState<[number, number]>([1, 1]);
  const [loop, setLoop] = useState(false);
  const [edits, setEdits] = useState<[Range | null, Range | null]>([null, null]);
  const [detections, setDetections] = useState<[Detection | null, Detection | null]>([null, null]);
  const [appliedOnset, setAppliedOnset] = useState(false);
  const [dtw, setDtw] = useState<Pair[] | null>(null);
  const [threshold, setThreshold] = useState(0.3);
  const [hold, setHold] = useState(0.3);
  const [syncMessage, setSyncMessage] = useState("");
  const [duration, setDuration] = useState<[number, number]>([0, 0]);
  const [time, setTime] = useState<number | null>(null);
  const cursor = useRef<number | null>(null);
  const transport = useRef<AbortController | null>(null);
  const [model, setModel] = useState<PoseFrame | null>(null);
  const [own, setOwn] = useState<PoseFrame | null>(null);
  const [engine, setEngine] = useState<PoseEngine | null>(null);
  const [loading, setLoading] = useState(false);
  const [modelError, setModelError] = useState("");
  const [mediaError, setMediaError] = useState("");
  const [fps, setFps] = useState(10);
  const [progress, setProgress] = useState<number | null>(null);
  const [timeline, setTimeline] = useState<Timeline | null>(null);
  const [showReport, setShowReport] = useState(false);
  const acquisition = useRef<PoseEngine | null>(null);
  const request = useRef<AbortController | null>(null);
  const animation = useRef<number | null>(null);
  const playing = useRef(false);
  const restored = useRef<[boolean, boolean]>([false, false]);
  const mounted = useRef(false);
  const ready = Boolean(modelUrl && ownUrl);
  const full = duration.map((end) => ({ start: 0, end }));
  const trims = duration.map((end, side) => trimRange(edits[side] ?? full[side], end));
  const [firstRange, secondRange] = trims;
  const relative = mode === "equal" || mode === "dtw"
    ? length(secondRange) / length(firstRange)
    : mode === "manual" ? individual[1] / individual[0] : 1;
  const modelRate = rate * (mode === "equal" ? base === "own" ? 1 / relative : 1
    : mode === "manual" ? individual[0] : 1);
  function mappingFor(next: Mode) {
    if (next === "dtw") return dtw ?? [];
    const [first, second] = trims;
    const ratio = next === "equal" ? length(second) / length(first) : next === "manual" ? individual[1] / individual[0] : 1;
    return linearMap(first, second, ratio, next === "manual" ? offset : 0);
  }
  const mapping = mappingFor(mode);
  const range = { start: mapping[0]?.model ?? 0, end: mapping.at(-1)?.model ?? 0 };
  const visibleTime = clamp(time ?? range.start, range.start, range.end);
  const canSync = ready && range.end > range.start;
  const typicalOwnRate = modelRate * relative;
  const dynamicExtreme = mode === "dtw" && mapping.slice(1).some((point, index) => {
    const prior = mapping[index];
    const speed = modelRate * (point.own - prior.own) / (point.model - prior.model);
    return speed > 0 && (speed < 0.25 || speed > 4);
  });
  const extreme = canSync && (dynamicExtreme || [modelRate, typicalOwnRate].some((value) => value < 0.25 || value > 4));
  const unsupported = canSync && (modelRate < limits.min || modelRate > limits.max ||
    (mode !== "dtw" && (typicalOwnRate < limits.min || typicalOwnRate > limits.max)));
  const reportError = useCallback(() => setModelError("このフレームを解析できませんでした。動画形式とブラウザーを確認してください。"), []);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      request.current?.abort();
      transport.current?.abort();
      if (animation.current !== null) cancelAnimationFrame(animation.current);
      acquisition.current?.detector.close();
      acquisition.current = null;
    };
  }, []);

  async function enable() {
    if (loading || engine) return;
    setLoading(true);
    setModelError("");
    try {
      const loaded = await loadPoseEngine();
      if (!mounted.current) { loaded.detector.close(); return; }
      acquisition.current = loaded;
      setEngine(loaded);
    } catch {
      if (mounted.current) setModelError("姿勢推定モデルを読み込めませんでした。通信環境を確認して再試行してください。");
    } finally {
      if (mounted.current) setLoading(false);
    }
  }

  function pause(includePreviews = true) {
    if (playing.current && overlayModel.current) remember(overlayModel.current.currentTime);
    playing.current = false;
    transport.current?.abort();
    transport.current = null;
    if (animation.current !== null) cancelAnimationFrame(animation.current);
    animation.current = null;
    overlayModel.current?.pause();
    overlayOwn.current?.pause();
    if (includePreviews) {
      previewModel.current?.pause();
      previewOwn.current?.pause();
    }
  }

  function remember(value: number | null) {
    cursor.current = value;
    setTime(value);
  }

  async function move(target: number, points: readonly Pair[], signal: AbortSignal) {
    const first = overlayModel.current;
    const second = overlayOwn.current;
    if (!first || !second || points.length < 2) return null;
    const start = points[0]?.model ?? 0, end = points.at(-1)?.model ?? 0;
    if (end <= start) return null;
    const next = clamp(target, start, end);
    const other = mapTime(points, next);
    remember(next);
    await Promise.all([positionVideo(first, next, signal), positionVideo(second, other.own, signal)]);
    return { first, second, speed: other.slope };
  }

  function seek(target: number, points: readonly Pair[] = mapping) {
    pause();
    const controller = new AbortController();
    transport.current = controller;
    setMediaError("");
    void move(target, points, controller.signal).catch(() => {
      if (!controller.signal.aborted) {
        setMediaError("指定した位置に移動できませんでした。動画の読み込みをご確認ください。");
        controller.abort();
      }
    }).finally(() => { if (transport.current === controller) transport.current = null; });
  }

  async function playFrom(target: number) {
    if (!overlayModel.current || !overlayOwn.current || !canSync || unsupported) return;
    pause();
    setMediaError("");
    const controller = new AbortController();
    transport.current = controller;
    try {
      const pair = await move(target, mapping, controller.signal);
      if (!pair || controller.signal.aborted) return;
      pair.first.playbackRate = modelRate;
      pair.second.playbackRate = clamp(modelRate * pair.speed, limits.min, limits.max);
      await Promise.all([pair.first.play(), ...(pair.speed === 0 ? [] : [pair.second.play()])]);
      if (controller.signal.aborted) return;
      playing.current = true;
      const tick = () => {
        if (!playing.current || transport.current !== controller) return;
        follow();
        if (playing.current && transport.current === controller) animation.current = requestAnimationFrame(tick);
      };
      animation.current = requestAnimationFrame(tick);
    } catch {
      if (controller.signal.aborted) return;
      pause();
      setMediaError("同期再生に失敗しました。動画を読み込み直すか、区間をご確認ください。");
    }
  }

  function play() {
    if (playing.current) return;
    const resume = cursor.current;
    void playFrom(resume === null || resume >= range.end - 0.01 ? range.start : resume);
  }

  function follow() {
    const first = overlayModel.current;
    const second = overlayOwn.current;
    if (!first || !second || first.seeking || !canSync || !playing.current) return;
    if (first.currentTime >= range.end - 0.006 || first.ended) {
      if (loop) void playFrom(range.start);
      else seek(range.end);
      return;
    }
    if (first.paused) return;
    const current = first.currentTime;
    setTime((last) => last === null || Math.abs(current - last) >= 0.035 ? current : last);
    if (second.seeking) return;
    const target = mapTime(mapping, first.currentTime);
    const speed = modelRate * target.slope;
    if (mode === "dtw" && speed < limits.min) second.pause();
    else {
      second.playbackRate = clamp(speed, limits.min, limits.max);
      if (second.paused && !second.ended) {
        const active = transport.current;
        void second.play().catch(() => { if (transport.current === active) pause(); });
      }
    }
    if (Math.abs(second.currentTime - target.own) > (mode === "dtw" ? 0.045 : 0.09)) second.currentTime = target.own;
  }

  function align() {
    const first = previewModel.current;
    const second = previewOwn.current;
    if (!first || !second || !first.videoWidth || !second.videoWidth) return;
    first.pause();
    second.pause();
    changeOffset((second.currentTime - trims[1].start) - (first.currentTime - trims[0].start) * individual[1] / individual[0], first.currentTime);
  }

  function changeOffset(nextOffset: number, target = visibleTime) {
    if (!Number.isFinite(nextOffset)) return;
    pause();
    remember(null);
    setMode("manual");
    setOffset(nextOffset);
    setTimeline(null);
    seek(target, linearMap(trims[0], trims[1], individual[1] / individual[0], nextOffset));
  }

  function selectMode(next: Mode) {
    pause();
    setTimeline(null);
    setMode(next);
    const points = mappingFor(next);
    if (points.length) seek(points[0].model, points);
  }

  function loadDuration(side: 0 | 1, seconds: number) {
    if (!Number.isFinite(seconds) || seconds <= 0) return;
    setDuration((previous) => side === 0 ? [seconds, previous[1]] : [previous[0], seconds]);
    if (restored.current[side]) return;
    restored.current[side] = true;
    try {
      const key = clips[side] && clips[side].key + ":" + side;
      const draft = clips[side] && drafts.current.get(clips[side].url);
      const raw = !draft && key ? deviceGet(key) : null;
      if (!draft && !raw) return;
      const saved = trimRange(draft ?? JSON.parse(raw!) as Range, seconds);
      setEdits((previous) => side === 0 ? [saved, previous[1]] : [previous[0], saved]);
      setMode("manual");
    } catch { setSyncMessage("保存済みの編集を読み込めませんでした。"); }
  }

  function editClip(side: 0 | 1, next: Range) {
    pause();
    remember(null);
    setOffset(0);
    const clip = clips[side];
    if (clip) drafts.current.set(clip.url, next);
    setEdits((previous) => side === 0 ? [next, previous[1]] : [previous[0], next]);
    setAppliedOnset(false);
    setDtw(null);
    setTimeline(null);
    if (mode !== "equal") setMode("manual");
  }

  function saveClip(side: 0 | 1) {
    const key = clips[side] && clips[side].key + ":" + side;
    if (!key) return;
    try {
      deviceSet(key, JSON.stringify(trims[side]));
      setSyncMessage(sideLabels[side] + "の編集を端末に保存しました。");
    } catch { setSyncMessage("この端末に編集を保存できませんでした。"); }
  }

  async function autoSync(kind: "onset" | "dtw") {
    if (!modelUrl || !ownUrl || !trims.every((item) => length(item) > 0) || request.current) return;
    pause();
    setSyncMessage("");
    setModelError("");
    const controller = new AbortController();
    request.current = controller;
    setProgress(0);
    try {
      let detector = acquisition.current;
      if (!detector) {
        detector = await loadPoseEngine();
        if (!mounted.current || controller.signal.aborted) { detector.detector.close(); return; }
        acquisition.current = detector;
        setEngine(detector);
      }
      const first = await sampleMotion(detector, modelUrl, trims[0], Math.min(fps, 15), controller.signal, (value) => setProgress(value / 2));
      const second = await sampleMotion(detector, ownUrl, trims[1], Math.min(fps, 15), controller.signal, (value) => setProgress(0.5 + value / 2));
      controller.signal.throwIfAborted();
      let message = "同期を適用しました。比較動画で対応を確認してください。";
      if (kind === "onset") {
        const a = detectMotion(first, threshold, hold), b = detectMotion(second, threshold, hold);
        setDetections([a, b]);
        if (!a?.onsetReliable || !b?.onsetReliable) {
          setSyncMessage("両方の動き出しを自動確定できませんでした。候補と動画を確認し、開始・終了ハンドルを調整してください。");
          return;
        }
        const modelRange = { start: a.range.start, end: a.reliable ? a.range.end : trims[0].end };
        const ownRange = { start: b.range.start, end: b.reliable ? b.range.end : trims[1].end };
        setEdits([modelRange, ownRange]);
        drafts.current.set(modelUrl, modelRange);
        drafts.current.set(ownUrl, ownRange);
        setOffset(0);
        setAppliedOnset(true);
        setDtw(null);
        setMode("onset");
        seek(modelRange.start, linearMap(modelRange, ownRange, 1, 0));
        message = "両方の動き出しを反映しました。必要に応じて区間を調整してください。";
        if (!a.reliable || !b.reliable) message += "終了が不明な動画は、元の編集の終了位置を使います。";
      } else {
        const points = warp(first, second);
        if (!points) {
          setSyncMessage("十分な姿勢の対応が見つかりませんでした。比較区間を短くするか、手動同期をお試しください。");
          return;
        }
        setDtw(points);
        setMode("dtw");
        seek(points[0].model, points);
      }
      setTimeline(null);
      setSyncMessage(message);
    } catch {
      if (!controller.signal.aborted) setSyncMessage("自動同期に失敗しました。動画やモデル取得の接続状況をご確認ください。");
      else if (mounted.current) setSyncMessage("自動同期を中止しました。");
    } finally {
      if (request.current === controller) request.current = null;
      if (mounted.current) setProgress(null);
    }
  }

  async function analyze() {
    if (!engine || !modelUrl || !ownUrl || !canSync || request.current) return;
    pause();
    previewModel.current?.pause();
    previewOwn.current?.pause();
    setModelError("");
    setTimeline(null);
    const controller = new AbortController();
    request.current = controller;
    setProgress(0);
    try {
      const result = await analyzeSeries(engine, [modelUrl, ownUrl], mapping, fps, controller.signal, setProgress);
      if (!controller.signal.aborted && mounted.current) setTimeline(result);
    } catch (error) {
      if (!controller.signal.aborted && mounted.current) setModelError(error instanceof Error ? error.message : "時系列分析に失敗しました。");
    } finally {
      if (request.current === controller) request.current = null;
      if (mounted.current) setProgress(null);
    }
  }

  return (
    <>
      <p className="practice-note">端末の動画ファイルを使用します。分析時はモデルと実行ファイルを取得し、映像はブラウザー内で処理します。YouTubeなどの埋め込み動画はフレームを直接取得できないため対象外です。</p>
      <p className="practice-note">上段は各動画の区間編集用です。2本を同時に見るには下の「同期再生」を使ってください。</p>
      <div className="practice-grid practice-previews">
        {([0, 1] as const).map((side) => {
          const source = clips[side]?.url;
          const video = side === 0 ? previewModel : previewOwn;
          return <div className="practice-clip" key={side}>
            <Preview label={sideLabels[side]} url={source} video={video} engine={!ready && progress === null ? engine : null}
              visible={skeleton} mirrored={side === 1 ? mirrored : undefined} onFrame={side === 0 ? setModel : setOwn}
              onError={reportError} onDuration={(seconds) => loadDuration(side, seconds)} onPlay={() => pause(false)} />
            {source && <TrimEditor label={sideLabels[side]} source={source} video={video} duration={duration[side]}
              range={trims[side]} detection={detections[side]} disabled={progress !== null}
              update={(next) => editClip(side, next)} save={() => saveClip(side)} />}
          </div>;
        })}
      </div>
      <section className="practice-section">
        <h2>同期比較</h2>
        {syncMessage && <p role="status">{syncMessage}</p>}
        {!ready ? <p>動画を2本選ぶと重ね合わせて比較できます。</p> : <>
          <fieldset className="practice-control-set" disabled={progress !== null || loading}>
            <legend>同期設定</legend>
            <div className="practice-controls">
              <label>比較モード<select value={mode} onChange={(event) => selectMode(event.target.value as Mode)}>
                {Object.entries(modeLabels).map(([value, label]) => <option key={value} value={value}
                  disabled={value === "onset" && !appliedOnset || value === "dtw" && !dtw}>{label}</option>)}
              </select></label>
              <button type="button" className="bijoux-button secondary" disabled={!duration.every(Boolean)}
                onClick={() => void autoSync("onset")}>動き出しを検出して合わせる</button>
              <button type="button" className="bijoux-button secondary" disabled={!duration.every(Boolean)}
                onClick={() => void autoSync("dtw")}>DTWで動作を同期する</button>
            </div>
            <details className="practice-detection">
              <summary>動き出しの検出条件</summary>
              <div className="practice-controls">
                <label>動きの閾値<input type="number" min={0.05} max={4} step={0.05}
                  value={threshold} onChange={(event) => { if (event.target.value) setThreshold(clamp(event.target.valueAsNumber, 0.05, 4)); }} /></label>
                <label>動きの継続（秒）<input type="number" min={0.12} max={3} step={0.05}
                  value={hold} onChange={(event) => { if (event.target.value) setHold(clamp(event.target.valueAsNumber, 0.12, 3)); }} /></label>
              </div>
              <p className="practice-note">自動同期では各動画を最大240点で解析します。開始・終了に短い静止を含めて撮影してください。速いカメラ移動や身体が隠れる場面では誤検出することがあります。</p>
            </details>
          </fieldset>
          <p className="practice-note">適用中の同期：{modeLabels[mode]}。{mode === "dtw" ? "自分の動画の速度を姿勢の対応に合わせて変えます。"
            : mode === "equal" ? "両方の比較区間の終点を合わせます。"
            : mode === "normal" ? "選択区間の先頭から、短い方が終わるまで同じ速度で再生します。" : ""}</p>
          {mode === "dtw" && dtw && <details>
            <summary>時間対応表（{dtw.length}点）</summary>
            <table className="practice-table"><thead><tr><th scope="col">お手本（秒）</th><th scope="col">自分（秒）</th></tr></thead>
              <tbody>{dtw.map((point) => <tr key={point.model}><td>{point.model.toFixed(2)}</td><td>{point.own.toFixed(2)}</td></tr>)}</tbody>
            </table>
          </details>}
          {extreme && <p role="alert">再生倍率が極端です。動画の区間、基準、全体の速度を確認してください。{unsupported && "この倍率では同期再生できません。"}</p>}
          <div className="practice-controls">
            <label>比較表示<select value={sideBySide ? "side" : "overlay"} onChange={(event) => setSideBySide(event.target.value === "side")}>
              <option value="overlay">重ね合わせ</option><option value="side">横並び</option>
            </select></label>
          </div>
          <div className="practice-composite" data-layout={sideBySide ? "side" : "overlay"}>
            <div className="practice-stage practice-comparison-track" aria-label="同期表示のお手本動画">
              <video ref={overlayModel} src={modelUrl} playsInline muted preload="metadata"
                onEnded={follow} onError={() => setMediaError("お手本の動画を読み込めませんでした。")} />
              <PoseLayer video={overlayModel} source={modelUrl!} engine={progress === null ? engine : null}
                visible={skeleton} color={styles.model} onFrame={setModel} onError={reportError} />
            </div>
            <div className="practice-stage practice-comparison-track practice-comparison-own" aria-label="同期表示の自分の動画">
              <video ref={overlayOwn} src={ownUrl} playsInline muted preload="metadata" data-mirrored={mirrored}
                style={sideBySide ? undefined : { opacity: opacity / 100, mixBlendMode: blend }}
                onError={() => setMediaError("自分の動画を読み込めませんでした。")} />
              <PoseLayer video={overlayOwn} source={ownUrl!} engine={progress === null ? engine : null} mirrored={mirrored}
                visible={skeleton} color={styles.own} onFrame={setOwn} onError={reportError} />
            </div>
          </div>
          <p className="practice-note">骨格はアイボリーがお手本、ピンクが自分です。同期再生は消音です。</p>
          <fieldset disabled={!canSync || progress !== null} className="practice-control-set">
            <div className="practice-controls">
              <button type="button" className="bijoux-button" disabled={unsupported} onClick={play}>同期再生</button>
              <button type="button" className="bijoux-button secondary" onClick={() => pause()}>一時停止</button>
              <button type="button" className="bijoux-button secondary" onClick={() => seek(range.start)}>最初に戻す</button>
              {[-1, 1].map((direction) => <button type="button" className="bijoux-button secondary" key={direction}
                onClick={() => seek(visibleTime + direction / 30)}>{direction < 0 ? "前へ" : "次へ"} 1/30秒</button>)}
            </div>
            <label>お手本の再生位置 {visibleTime.toFixed(2)} 秒<input className="practice-range" type="range"
              min={range.start} max={range.end} step="any" value={visibleTime}
              onChange={(event) => seek(Number(event.target.value))} /></label>
            {canSync && <p className="practice-note">自分の再生位置 {mapTime(mapping, visibleTime).own.toFixed(2)} 秒</p>}
            <div className="practice-controls">
              <label>全体の再生速度<select value={rate} onChange={(event) => { pause(); setRate(Number(event.target.value)); }}>
                <option value={0.25}>0.25倍</option><option value={0.5}>0.5倍</option><option value={0.75}>0.75倍</option><option value={1}>等速</option></select></label>
              {mode === "equal" && <label>基準動画<select value={base} onChange={(event) => {
                pause(); setBase(event.target.value === "own" ? "own" : "model");
              }}><option value="model">お手本</option><option value="own">自分</option></select></label>}
              {mode === "manual" && ([0, 1] as const).map((side) => <label key={side}>{sideLabels[side]}の速度
                <select value={individual[side]} onChange={(event) => {
                  pause();
                  const speed = Number(event.target.value);
                  setIndividual(side === 0 ? [speed, individual[1]] : [individual[0], speed]);
                  setTimeline(null);
                }}>{[0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4].map((speed) => <option key={speed} value={speed}>{speed}倍</option>)}</select></label>)}
              <label className="practice-check"><input type="checkbox" checked={loop} onChange={(event) => { pause(); setLoop(event.target.checked); }} />同期区間をループ</label>
              <button className="text-link" type="button" onClick={() => {
                setRate(1); setIndividual([1, 1]); selectMode("normal");
              }}>元の速度に戻す</button>
              <label>同期のずれ（秒）<input key={offset} type="number" step="0.01" defaultValue={offset.toFixed(2)}
                onBlur={(event) => {
                  const value = event.currentTarget.valueAsNumber;
                  if (Number.isFinite(value) && Math.abs(value - offset) >= 0.005) changeOffset(value);
                }}
                onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }} /></label>
            </div>
          </fieldset>
          {canSync && <p className="practice-note">お手本 {modelRate.toFixed(2)}倍 ／ 自分 {mode === "dtw" ? "可変" : typicalOwnRate.toFixed(2) + "倍"}。</p>}
          <div className="practice-controls">
            <button type="button" className="text-link" onClick={align} disabled={progress !== null}>上のプレビュー位置を合わせる</button>
            <button type="button" className="text-link" onClick={() => changeOffset(0)} disabled={progress !== null}>同期位置をリセット</button>
          </div>
          <p className="practice-note">同期のずれは各区間の開始位置からの相対値です。1/30秒送りは実際のフレーム境界により前後します。</p>
          {duration.every((value) => value > 0) && !canSync && <p role="status">動画の重なる時間がありません。同期位置を調整してください。</p>}
          <div className="practice-controls">
            <label>自分の動画の透明度 {opacity}%<input className="practice-range" type="range" min={0} max={100} value={opacity} disabled={sideBySide} onChange={(event) => setOpacity(Number(event.target.value))} /></label>
            <label>合成方法<select value={blend} disabled={sideBySide} onChange={(event) => setBlend(event.target.value as typeof blend)}>
              <option value="normal">通常表示</option><option value="difference">差分表示</option>
            </select></label>
          </div>
        </>}
        {mediaError && <p role="alert">{mediaError}</p>}
      </section>
      <section className="practice-section">
        <h2>フォーム分析</h2>
        <div className="practice-controls">
          <label className="practice-check"><input type="checkbox" checked={mirrored} onChange={(event) => setMirrored(event.target.checked)} />自分の動画を左右反転</label>
          <label className="practice-check"><input type="checkbox" checked={skeleton} onChange={(event) => setSkeleton(event.target.checked)} />骨格を表示</label>
          {!engine && <button type="button" className="bijoux-button" disabled={loading || progress !== null || !(modelUrl || ownUrl)} onClick={enable}>
            {loading ? "モデルを読み込み中…" : modelError ? "モデルを再読み込み" : "姿勢推定を有効にする"}
          </button>}
        </div>
        {engine && <p className="practice-note">全身33点を推定します。白い輪郭点は信頼度が低い点で、計測対象から外します。{ready && "2本選択時は同期表示で推定します。"}</p>}
        {modelError && <p role="alert">{modelError}</p>}
        {progress !== null && <div className="practice-controls">
          <progress aria-label="動画解析の進捗" max={1} value={progress} />
          <button type="button" className="text-link" onClick={() => request.current?.abort()}>分析を中止</button>
        </div>}
        {ready && engine && <div className="practice-controls">
          <label>時系列の解析密度<select disabled={progress !== null} value={fps} onChange={(event) => setFps(Number(event.target.value))}>
            {[5, 10, 15, 30].map((value) => <option key={value} value={value}>{value} 点/秒</option>)}
          </select></label>
          <button type="button" className="bijoux-button" disabled={!canSync || progress !== null} onClick={analyze}>時系列を分析する</button>
        </div>}
        {ready && engine && <p className="practice-note">分析は最大1,200時点です。長い動画は解析密度を自動で下げます。</p>}
      </section>
      {(engine || showReport)
        ? <PoseReport model={model} own={own} timeline={timeline} offset={mapping[0] ? mapping[0].own - mapping[0].model : offset}
          expectedOwn={model && mapping.length ? mapTime(mapping, model.time).own : undefined} onSeek={seek} />
        : <button type="button" className="bijoux-button secondary" onClick={() => setShowReport(true)}>保存済みの分析を開く</button>}
    </>
  );
}

function Preview({ label, url, video, engine, visible, mirrored, onFrame, onError, onDuration, onPlay }: {
  label: string; url?: string; video: RefObject<HTMLVideoElement | null>; engine: PoseEngine | null;
  visible: boolean; mirrored?: boolean; onFrame: (frame: PoseFrame | null) => void; onError: () => void;
  onDuration: (seconds: number) => void;
  onPlay: () => void;
}) {
  return <section>
    <h2>{label}</h2>
    <div className="practice-stage">
      {url ? <>
        <video src={url} ref={video} controls playsInline preload="metadata" data-mirrored={mirrored}
          onLoadedMetadata={(event) => onDuration(event.currentTarget.duration)} onError={onError} onPlay={onPlay} />
        <PoseLayer source={url} video={video} engine={engine} visible={visible} mirrored={mirrored}
          color={mirrored === undefined ? styles.model : styles.own} onFrame={onFrame} onError={onError} />
      </> : <p>動画ファイルを選択してください。</p>}
    </div>
  </section>;
}
