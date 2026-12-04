import assert from "node:assert/strict";
import test from "node:test";
import { angle, difference, measure } from "./pose-math.ts";

const origin = { x: 0, y: 0, z: 0 };
const horizontal = { x: 1, y: 0, z: 0 };

test("calculates 0, 45, 90, and 180 degrees", () => {
  for (const [point, degrees] of [
    [horizontal, 0], [{ x: 1, y: 1 }, 45], [{ x: 0, y: 1 }, 90], [{ x: -1, y: 0 }, 180],
  ]) {
    assert.ok(Math.abs(angle(horizontal, origin, point) - degrees) < 1e-10);
  }
});

test("distinguishes projected angles from depth and rejects missing or degenerate points", () => {
  const depth = { x: 1, y: 0, z: 1 };
  assert.equal(angle(horizontal, origin, depth), 0);
  assert.ok(Math.abs(angle(horizontal, origin, depth, "3d") - 45) < 1e-10);
  assert.equal(angle(horizontal, origin, { x: 1, y: 1 }, "3d"), null);
  assert.equal(angle(origin, origin, horizontal), null);
  assert.equal(difference(90, null), null);
  assert.equal(difference(90, 75), -15);
});

test("corrects for video aspect ratio and rejects low-visibility landmarks", () => {
  const points = Array.from({ length: 33 }, () => ({ ...origin, visibility: 1 }));
  points[23] = { x: 0.5, y: 0, z: 0, visibility: 1 };
  points[27] = { x: 0.5, y: 1, z: 0, visibility: 1 };
  assert.ok(Math.abs(measure(points, points, 200, 100)["2d"][0] - 45) < 1e-10);
  points[27].visibility = 0.1;
  assert.equal(measure(points, points, 200, 100)["2d"][0], null);
  assert.equal(measure(points, [], 200, 100)["3d"][0], null);
});
