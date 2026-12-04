const epsilon = 0.001;

function waitUntil(video: HTMLVideoElement, event: string, signal: AbortSignal, ready: () => boolean, start?: () => void) {
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) { reject(signal.reason); return; }
    const finish = (error?: unknown) => {
      clearTimeout(timer);
      video.removeEventListener(event, check);
      video.removeEventListener("error", fail);
      signal.removeEventListener("abort", cancel);
      if (error) reject(error);
      else resolve();
    };
    const fail = () => finish(new Error("動画の読み込み、または再生位置の移動が完了しませんでした。"));
    const cancel = () => finish(signal.reason);
    const check = () => { if (ready()) finish(); };
    const timer = setTimeout(fail, 8000);
    video.addEventListener(event, check);
    video.addEventListener("error", fail);
    signal.addEventListener("abort", cancel, { once: true });
    try {
      if (video.error) { fail(); return; }
      if (start) start();
      else check();
    } catch (error) { finish(error); }
  });
}

/** Resolve once the media element has completed the requested seek. */
export async function positionVideo(video: HTMLVideoElement, seconds: number, signal: AbortSignal) {
  await waitUntil(video, "loadedmetadata", signal, () => video.readyState >= 1);
  signal.throwIfAborted();
  const target = Math.max(0, Math.min(video.duration, seconds));
  const needsSeek = Math.abs(video.currentTime - target) >= epsilon;
  await waitUntil(video, "seeked", signal, () => !video.seeking && Math.abs(video.currentTime - target) < 0.04,
    needsSeek ? () => { video.currentTime = target; } : undefined);
}
