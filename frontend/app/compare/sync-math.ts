export type Range = { start: number; end: number };
export type Mode = "normal" | "manual" | "onset" | "equal" | "dtw";
export type Pair = { model: number; own: number };
export type Feature = { time: number; shape: (number | null)[]; angles: (number | null)[] };
export type Detection = { range: Range; reliable: boolean; onsetReliable: boolean };
export const limits = { min: 0.0625, max: 16 };
export const length = (range: Range) => Math.max(0, range.end - range.start);
export const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));

export function trimRange(value: Range, duration: number): Range {
  if (!Number.isFinite(duration) || duration <= 0) return { start: 0, end: 0 };
  const minimum = Math.min(duration, 0.01);
  const start = clamp(Number.isFinite(value.start) ? value.start : 0, 0, duration - minimum);
  const end = clamp(Number.isFinite(value.end) ? value.end : duration, start + minimum, duration);
  return { start, end };
}

export function linearMap(model: Range, own: Range, ratio: number, shift: number): Pair[] {
  if (!length(model) || !length(own) || !Number.isFinite(ratio) || ratio <= 0) return [];
  // own(t) = own.start + (t - model.start) * ratio + shift
  const start = Math.max(model.start, model.start - shift / ratio);
  const end = Math.min(model.end, model.start + (length(own) - shift) / ratio);
  if (end <= start) return [];
  const toOwn = (time: number) => clamp(own.start + (time - model.start) * ratio + shift, own.start, own.end);
  return [{ model: start, own: toOwn(start) }, { model: end, own: toOwn(end) }];
}

export function mapTime(points: readonly Pair[], time: number): { own: number; slope: number } {
  if (points.length < 2) return { own: 0, slope: 1 };
  let lo = 0, hi = points.length - 1;
  while (hi - lo > 1) {
    const middle = (lo + hi) >>> 1;
    if (points[middle].model <= time) lo = middle;
    else hi = middle;
  }
  const a = points[lo], b = points[hi];
  const slope = (b.own - a.own) / (b.model - a.model);
  return { own: a.own + clamp(time - a.model, 0, b.model - a.model) * slope, slope };
}

export function motionDistance(a: Feature, b: Feature): number | null {
  function rms(left: (number | null)[], right: (number | null)[], minimum: number) {
    let sum = 0, count = 0;
    left.forEach((value, index) => {
      const other = right[index];
      if (value !== null && other != null) { sum += (value - other) ** 2; count++; }
    });
    return count >= minimum ? Math.sqrt(sum / count) : null;
  }
  const shape = rms(a.shape, b.shape, 8);
  const angles = rms(a.angles, b.angles, 3);
  if (shape === null && angles === null) return null;
  if (shape === null) return angles;
  if (angles === null) return shape;
  return 0.65 * shape + 0.35 * angles;
}

export function detectMotion(frames: readonly Feature[], threshold: number, hold: number): Detection | null {
  if (frames.length < 5) return null;
  const speed = frames.slice(1).map((frame, i) => {
    const gap = motionDistance(frame, frames[i]);
    return gap === null || frame.time <= frames[i].time ? null : gap / (frame.time - frames[i].time);
  });
  const smooth = speed.map((value, index) => {
    if (value === null) return null;
    const neighbors = speed.slice(Math.max(0, index - 1), index + 2)
      .filter((entry): entry is number => entry !== null).sort((a, b) => a - b);
    return neighbors[Math.floor(neighbors.length / 2)];
  });
  const runs: Range[] = [];
  let runStart: number | null = null;
  smooth.forEach((value, index) => {
    if (value !== null && value >= threshold) {
      runStart ??= frames[index].time;
      if (index < smooth.length - 1) return;
    }
    const end = frames[value !== null && value >= threshold ? index + 1 : index].time;
    if (runStart !== null && end - runStart >= hold) runs.push({ start: runStart, end });
    runStart = null;
  });
  if (!runs.length) return null;
  const range = { start: runs[0].start, end: runs[runs.length - 1].end };
  const coverage = speed.filter((value) => value !== null).length / speed.length;
  const active = runs.reduce((total, run) => total + length(run), 0);
  const step = (frames.at(-1)!.time - frames[0].time) / (frames.length - 1);
  const onset = frames.findIndex((frame) => frame.time === range.start);
  const leadIn = speed.slice(Math.max(0, onset - 3), onset);
  const onsetReliable = coverage >= 0.75 && active >= hold && active >= length(range) / 3
    && leadIn.length >= 2 && leadIn.filter((value) => value !== null && value < threshold).length >= 2;
  return { range, onsetReliable, reliable: onsetReliable && range.end < frames.at(-1)!.time - step / 2 };
}

// Banded, endpoint-anchored DTW. Penalize horizontal/vertical steps and reject unusable evidence.
export function warp(model: readonly Feature[], own: readonly Feature[]): Pair[] | null {
  const n = model.length, m = own.length;
  if (n < 5 || m < 5 || n > 240 || m > 240) return null;
  function includesMovement(frames: readonly Feature[]) {
    const first = frames.find((frame) => motionDistance(frame, frame) !== null);
    return Boolean(first && frames.some((frame) => (motionDistance(first, frame) ?? 0) >= 0.04));
  }
  if (!includesMovement(model) || !includesMovement(own)) return null;
  const costs = new Float64Array(n * m).fill(Infinity);
  const path = new Uint8Array(n * m);
  const evidence = new Uint8Array(n * m);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < m; j++) {
      if (Math.abs(i / (n - 1) - j / (m - 1)) > 0.25) continue;
      const index = i * m + j;
      const distance = motionDistance(model[i], own[j]);
      evidence[index] = distance === null ? 0 : 1;
      if (i === 0 && j === 0) { costs[index] = distance ?? 0.6; continue; }
      const diagonal = i && j ? costs[index - m - 1] : Infinity;
      const up = i ? costs[index - m] + 0.045 : Infinity;
      const left = j ? costs[index - 1] + 0.045 : Infinity;
      const best = Math.min(diagonal, up, left);
      costs[index] = best + (distance ?? 0.6);
      path[index] = best === diagonal ? 1 : best === up ? 2 : 3;
    }
  }
  if (!Number.isFinite(costs.at(-1))) return null;
  const groups = Array.from({ length: n }, () => ({ sum: 0, count: 0 }));
  let observed = 0, steps = 0;
  for (let i = n - 1, j = m - 1; ;) {
    const index = i * m + j;
    groups[i].sum += own[j].time;
    groups[i].count++;
    observed += evidence[index];
    steps++;
    if (!i && !j) break;
    const move = path[index];
    if (move !== 3) i--;
    if (move !== 2) j--;
  }
  if (observed / steps < 0.75 || costs.at(-1)! / steps > 0.48) return null;
  return groups.map(({ sum, count }, i) => ({
    model: model[i].time, own: i === 0 ? own[0].time : i === n - 1 ? own[m - 1].time : sum / count,
  }));
}
