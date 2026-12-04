"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type PointerEvent, type RefObject } from "react";
import { makeThumbnails } from "./pose-series";
import { clamp, trimRange, type Detection, type Range } from "./sync-math";
import { positionVideo } from "./media-seek";

const display = (time: number) => Number(time.toFixed(3));
function seekPreview(element: HTMLVideoElement, time: number) { element.currentTime = time; }
function pointerTime(event: PointerEvent<HTMLElement>, duration: number) {
  const box = event.currentTarget.parentElement?.getBoundingClientRect();
  return box?.width ? clamp((event.clientX - box.left) / box.width, 0, 1) * duration : NaN;
}

export default function TrimEditor({ label, source, video, duration, range, detection, disabled, update, save }: {
  label: string; source: string; video: RefObject<HTMLVideoElement | null>; duration: number;
  range: Range; detection: Detection | null; disabled: boolean;
  update: (range: Range) => void; save: () => void;
}) {
  const [thumbs, setThumbs] = useState<string[] | null>(null);
  const [position, setPosition] = useState(0);
  const [loop, setLoop] = useState(false);
  const [status, setStatus] = useState("");
  const [frameStep, setFrameStep] = useState<number | null>(null);
  const playback = useRef<AbortController | null>(null);
  useEffect(() => () => playback.current?.abort(), [range.start, range.end]);

  useEffect(() => {
    const abort = new AbortController();
    void makeThumbnails(source, abort.signal).then((items) => {
      if (!abort.signal.aborted) setThumbs(items);
    }).catch(() => { if (!abort.signal.aborted) setThumbs([]); });
    return () => abort.abort();
  }, [source]);

  useEffect(() => {
    const element = video.current;
    if (!element || !duration) return;
    const track = () => {
      if (!element.paused && !element.seeking) {
        if (element.currentTime < range.start) element.currentTime = range.start;
        if (element.currentTime >= range.end) {
          if (loop && range.end < duration) element.currentTime = range.start;
          else {
            element.pause();
            if (!loop) element.currentTime = range.end;
          }
        }
      }
      setPosition(element.currentTime);
    };
    const ended = () => {
      if (loop) {
        element.currentTime = range.start;
        void element.play().catch(() => setStatus("区間を再生できませんでした。"));
      }
    };
    const start = () => {
      if (element.currentTime < range.start || element.currentTime >= range.end) element.currentTime = range.start;
    };
    let id: number | undefined;
    let last: VideoFrameCallbackMetadata | undefined;
    if (element.requestVideoFrameCallback) {
      const frame: VideoFrameRequestCallback = (_, current) => {
        if (last && !element.paused && !element.seeking && current.presentedFrames === last.presentedFrames + 1) {
          const step = current.mediaTime - last.mediaTime;
          if (step >= 1 / 150 && step <= 0.2) setFrameStep(step);
        }
        last = current;
        id = element.requestVideoFrameCallback(frame);
      };
      id = element.requestVideoFrameCallback(frame);
    }
    for (const event of ["timeupdate", "seeked"]) element.addEventListener(event, track);
    element.addEventListener("play", start);
    element.addEventListener("ended", ended);
    return () => {
      if (id !== undefined) element.cancelVideoFrameCallback(id);
      for (const event of ["timeupdate", "seeked"]) element.removeEventListener(event, track);
      element.removeEventListener("play", start);
      element.removeEventListener("ended", ended);
    };
  }, [duration, loop, range.start, range.end, video]);

  function adjust(edge: keyof Range, time: number, preview = true) {
    if (!Number.isFinite(time)) return;
    const minimum = Math.min(duration, 0.01);
    const next = edge === "start"
      ? { ...range, start: clamp(time, 0, Math.max(0, range.end - minimum)) }
      : { ...range, end: clamp(time, range.start + minimum, duration) };
    if (Math.abs(next[edge] - range[edge]) < 0.0005) return;
    if (preview && video.current) {
      video.current.pause();
      seekPreview(video.current, next[edge]);
    }
    update(trimRange(next, duration));
  }

  async function playRange() {
    const element = video.current;
    if (!element) return;
    setStatus("");
    playback.current?.abort();
    const controller = new AbortController();
    playback.current = controller;
    element.pause();
    try {
      await positionVideo(element, range.start, controller.signal);
      controller.signal.throwIfAborted();
      await element.play();
    } catch {
      if (!controller.signal.aborted) setStatus("区間を再生できませんでした。");
    }
  }

  return <fieldset className="trim-editor" aria-label={label + "のトリミング"} disabled={!duration || disabled}>
    <legend>比較区間</legend>
    <div className="trim-strip" aria-hidden="true">
      {thumbs?.map((src, index) => <Image key={index} src={src} alt="" width={120} height={72} unoptimized />)}
      {duration > 0 && <>
        <span className="trim-selected" style={{ insetInlineStart: range.start / duration * 100 + "%",
          insetInlineEnd: (1 - range.end / duration) * 100 + "%" }} />
        {detection && Object.entries(detection.range).map(([edge, time]) => <span key={edge} className="trim-marker"
          style={{ left: time / duration * 100 + "%" }} />)}
        {!disabled && (["start", "end"] as const).map((edge) => <span key={edge} className="trim-handle"
          data-edge={edge} style={{ left: range[edge] / duration * 100 + "%" }}
          onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); }}
          onPointerMove={(event) => {
            if (event.currentTarget.hasPointerCapture(event.pointerId)) adjust(edge, pointerTime(event, duration), false);
          }}
          onPointerUp={(event) => {
            const next = pointerTime(event, duration);
            if (video.current && Number.isFinite(next)) seekPreview(video.current,
              edge === "start" ? Math.min(next, range.end) : Math.max(next, range.start));
            adjust(edge, next, false);
          }} />)}
      </>}
    </div>
    {thumbs === null && <p className="practice-note">サムネイルを読み込んでいます。</p>}
    {thumbs?.length === 0 && <p className="practice-note">サムネイルを表示できません。秒数で区間を指定できます。</p>}
    {detection && <p className="practice-note">AI候補 {display(detection.range.start)}〜{display(detection.range.end)} 秒
      {!detection.reliable && "（要確認）"}</p>}
    {detection && <button type="button" className="bijoux-button secondary"
      onClick={() => update(trimRange(detection.range, duration))}>検出候補を編集に反映</button>}
    {(["start", "end"] as const).map((edge) => {
      const name = edge === "start" ? "開始" : "終了";
      const step = frameStep ?? 1 / 30;
      return <div key={edge} className="trim-edge">
        <label>{name}ハンドル<input className="practice-range" type="range" step="any" min={0} max={duration || 0}
          value={range[edge]} onChange={(event) => adjust(edge, event.target.valueAsNumber)} /></label>
        <div className="practice-controls">
          <label>{name}（秒）<input key={String(range[edge])} type="number" min={0} max={duration} step={0.1}
            defaultValue={display(range[edge])} onBlur={(event) => adjust(edge, event.currentTarget.valueAsNumber)}
            onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }} /></label>
          <button type="button" className="bijoux-button secondary" onClick={() => adjust(edge, video.current?.currentTime ?? 0)}>現在位置を{name}にする</button>
          <div className="practice-controls" role="group" aria-label={name + "の微調整"}>
            {[-0.1, -step, step, 0.1].map((delta, index) => <button type="button" className="bijoux-button secondary" key={index}
              onClick={() => adjust(edge, range[edge] + delta)}>{["−0.1秒", "−1フレーム", "+1フレーム", "+0.1秒"][index]}</button>)}
          </div>
        </div>
      </div>;
    })}
    <p className="practice-note">現在 {display(position)} 秒。フレーム送りは{frameStep ? "再生時に観測した間隔" : "約1/30秒"}が目安です。</p>
    <div className="practice-controls">
      <button type="button" className="bijoux-button secondary" onClick={playRange}>選択区間を再生</button>
      <label className="practice-check"><input type="checkbox" checked={loop} onChange={(event) => setLoop(event.target.checked)} />個別ループ</label>
      <button type="button" className="text-link" onClick={() => update({ start: 0, end: duration })}>編集をリセット</button>
      <button type="button" className="bijoux-button secondary" onClick={save}>この動画の編集を保存</button>
    </div>
    {status && <p role="status">{status}</p>}
  </fieldset>;
}
