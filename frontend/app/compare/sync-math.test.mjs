import assert from "node:assert/strict";
import test from "node:test";
import { detectMotion, linearMap, mapTime, trimRange, warp } from "./sync-math.ts";

const segment = (start, end) => ({ start, end });
const feature = (time, value) => ({ time, shape: Array(16).fill(value), angles: Array(6).fill(value) });

test("trim clamps to source and equal time maps both endpoints for unequal segments", () => {
  assert.deepEqual(trimRange(segment(-2, 14), 8), segment(0, 8));
  const mapping = linearMap(segment(2, 6), segment(1, 7), 6 / 4, 0);
  assert.deepEqual(mapping, [{ model: 2, own: 1 }, { model: 6, own: 7 }]);
  assert.deepEqual(mapTime(mapping, 4), { own: 4, slope: 1.5 });
  assert.equal(mapTime(mapping, 0).own, 1);
  assert.equal(mapTime(mapping, 10).own, 7);
});

test("manual shift clips the overlap on either side", () => {
  assert.deepEqual(linearMap(segment(2, 6), segment(1, 7), 1, -2), [{ model: 4, own: 1 }, { model: 6, own: 3 }]);
  assert.deepEqual(linearMap(segment(2, 6), segment(1, 7), 1, 4), [{ model: 2, own: 5 }, { model: 4, own: 7 }]);
  assert.deepEqual(linearMap(segment(2, 6), segment(1, 7), 1, 7), []);
});

test("2–12s and 5–13s align at both endpoints with a 0.8 rate", () => {
  const mapping = linearMap(segment(2, 12), segment(5, 13), 0.8, 0);
  assert.deepEqual(mapping, [{ model: 2, own: 5 }, { model: 12, own: 13 }]);
  assert.deepEqual(mapTime(mapping, 7), { own: 9, slope: 0.8 });
});

test("persistent onset and ending are distinguished from stillness and edge ambiguity", () => {
  const points = Array.from({ length: 21 }, (_, i) => feature(i / 10, Math.min(5, Math.max(0, i - 6)) / 4));
  const detected = detectMotion(points, 0.5, 0.3);
  assert.equal(detected?.reliable, true);
  assert.ok(Math.abs(detected.range.start - 0.6) <= 0.1);
  assert.ok(Math.abs(detected.range.end - 1.1) <= 0.1);
  assert.equal(detectMotion(points.slice(6, 13), 0.5, 0.3)?.reliable, false);
  const movesThroughEnd = detectMotion(points.slice(0, 11), 0.5, 0.3);
  assert.equal(movesThroughEnd?.onsetReliable, true);
  assert.equal(movesThroughEnd?.reliable, false);
  assert.equal(detectMotion(points.map(({ time }) => feature(time, 0)), 0.5, 0.3), null);
});

test("DTW maps unequal speeds monotonically and rejects missing or discordant evidence", () => {
  const model = Array.from({ length: 24 }, (_, i) => feature(i / 10, i / 24));
  const own = Array.from({ length: 32 }, (_, i) => feature(i / 8 + 1, (i / 31) ** 1.5));
  const path = warp(model, own);
  assert.ok(path);
  assert.deepEqual(path[0], { model: 0, own: 1 });
  assert.equal(path.at(-1).own, own.at(-1).time);
  assert.ok(path.every((point, index) => !index || point.own >= path[index - 1].own));
  assert.ok(path[12].own > 3.1, "slower movement at the beginning shifts intermediate poses");
  assert.equal(warp(model, own.map(({ time }) => feature(time, null))), null);
  assert.equal(warp(model, own.map(({ time }) => feature(time, 5))), null);
  assert.equal(warp(model.map(({ time }) => feature(time, 0)), own.map(({ time }) => feature(time, 0))), null);
});
