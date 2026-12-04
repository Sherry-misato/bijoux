import { detectFrame, type PoseEngine } from "./pose-engine";
import type { Angles } from "./pose-math";
import { length, mapTime, type Feature, type Pair, type Range } from "./sync-math";

export type Sample = { time: number; ownTime?: number; model: Angles; own: Angles };
export type Timeline = { samples: Sample[]; fps: number; offset: number; mapping?: readonly Pair[] };

function waitForVideo(video: HTMLVideoElement, event: string, signal: AbortSignal, action: () => void) {
  return new Promise<void>((resolve, reject) => {
    signal.throwIfAborted();
    const cleanup = () => {
      clearTimeout(timer);
      video.removeEventListener(event, done);
      video.removeEventListener("error", fail);
      signal.removeEventListener("abort", cancel);
    };
    const done = () => { cleanup(); resolve(); };
    const fail = () => { cleanup(); reject(new Error("動画フレームを読み込めませんでした。")); };
    const cancel = () => { cleanup(); reject(signal.reason); };
    const timer = setTimeout(fail, 10_000);
    video.addEventListener(event, done, { once: true });
    video.addEventListener("error", fail, { once: true });
    signal.addEventListener("abort", cancel, { once: true });
    try { action(); } catch (error) { cleanup(); reject(error); }
  });
}

function videoForAnalysis() {
  const video = document.createElement("video");
  video.preload = "auto";
  video.muted = true;
  video.playsInline = true;
  return video;
}

function release(video: HTMLVideoElement) {
  video.removeAttribute("src");
  video.load();
}

function seekVideo(video: HTMLVideoElement, time: number, signal: AbortSignal) {
  const actual = Math.min(time, Math.max(0, video.duration - 0.002));
  return Math.abs(video.currentTime - actual) < 0.001
    ? Promise.resolve()
    : waitForVideo(video, "seeked", signal, () => { video.currentTime = actual; });
}

export async function makeThumbnails(url: string, signal: AbortSignal): Promise<string[]> {
  const video = videoForAnalysis();
  try {
    await waitForVideo(video, "loadeddata", signal, () => { video.src = url; });
    if (!Number.isFinite(video.duration) || video.duration <= 0) return [];
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context || !video.videoWidth) return [];
    canvas.width = 120;
    canvas.height = Math.max(24, Math.min(90, Math.round(120 * video.videoHeight / video.videoWidth)));
    const thumbs = [];
    for (let i = 0; i < 6; i++) {
      await seekVideo(video, (i + 0.5) * video.duration / 6, signal);
      const scale = Math.max(canvas.width / video.videoWidth, canvas.height / video.videoHeight);
      const w = video.videoWidth * scale, h = video.videoHeight * scale;
      context.drawImage(video, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
      thumbs.push(canvas.toDataURL("image/webp", 0.65));
    }
    return thumbs;
  } finally { release(video); }
}

export async function sampleMotion(
  engine: PoseEngine, source: string, range: Range, fps: number, signal: AbortSignal,
  progress: (value: number) => void,
): Promise<Feature[]> {
  const video = videoForAnalysis();
  try {
    await waitForVideo(video, "loadeddata", signal, () => { video.src = source; });
    const count = Math.max(2, Math.min(240, Math.ceil(length(range) * fps) + 1));
    const result: Feature[] = [];
    for (let i = 0; i < count; i++) {
      signal.throwIfAborted();
      const time = range.start + length(range) * i / (count - 1);
      await seekVideo(video, time, signal);
      const frame = detectFrame(engine.detector, video);
      const points = frame.points;
      const aspect = frame.width / frame.height;
      const point = (index: number) => {
        const p = points[index];
        return p && (p.visibility ?? 0) >= 0.55 ? { x: p.x * aspect, y: p.y } : null;
      };
      const center = (a: number, b: number) => {
        const left = point(a), right = point(b);
        return left && right ? { x: (left.x + right.x) / 2, y: (left.y + right.y) / 2 } : null;
      };
      const hip = center(23, 24), shoulder = center(11, 12);
      const scale = hip && shoulder ? Math.hypot(hip.x - shoulder.x, hip.y - shoulder.y) : 0;
      const shape = [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28].flatMap((index) => {
        const p = point(index);
        return hip && p && scale > 0.015 ? [(p.x - hip.x) / scale, (p.y - hip.y) / scale] : [null, null];
      });
      result.push({ time, shape, angles: frame.angles["2d"].map((angle) => angle === null ? null : angle / 180) });
      if (i % 4 === 0 || i === count - 1) {
        progress((i + 1) / count);
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    }
    return result;
  } finally { release(video); }
}

export async function analyzeSeries(
  engine: PoseEngine, sources: [string, string], mapping: readonly Pair[], requestedFps: number,
  signal: AbortSignal, progress: (value: number) => void,
): Promise<Timeline> {
  const videos = sources.map(videoForAnalysis);
  try {
    await Promise.all(videos.map((video, index) => waitForVideo(video, "loadeddata", signal, () => { video.src = sources[index]; })));
    const [model, own] = videos;
    const start = mapping[0]?.model ?? 0, end = mapping.at(-1)?.model ?? 0;
    if (end <= start) throw new Error("2本の動画に重なる時間がありません。同期位置を調整してください。");
    const fps = Math.min(requestedFps, 1200 / (end - start));
    const count = Math.min(1200, Math.ceil((end - start) * fps));
    const samples: Sample[] = [];
    for (let index = 0; index < count; index++) {
      signal.throwIfAborted();
      const time = start + index / fps;
      const ownTime = mapTime(mapping, time).own;
      const times = [time, ownTime];
      await Promise.all(videos.map((video, side) => seekVideo(video, times[side], signal)));
      signal.throwIfAborted();
      samples.push({ time, ownTime, model: detectFrame(engine.detector, model).angles, own: detectFrame(engine.detector, own).angles });
      if (index % 8 === 0 || index === count - 1) {
        progress((index + 1) / count);
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    }
    return { samples, fps, offset: mapping[0].own - start, mapping };
  } finally {
    videos.forEach(release);
  }
}
