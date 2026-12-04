export type Point = { x: number; y: number; z?: number; visibility?: number };
export type Dimension = "2d" | "3d";
export const confidenceThreshold = 0.55;

export function reliable(point?: Point) {
  return Boolean(point && Number.isFinite(point.x) && Number.isFinite(point.y) &&
    (point.visibility ?? 0) >= confidenceThreshold);
}

export function angle(a: Point, vertex: Point, c: Point, dimension: Dimension = "2d") {
  const u = [a.x - vertex.x, a.y - vertex.y];
  const v = [c.x - vertex.x, c.y - vertex.y];
  if (dimension === "3d") {
    u.push((a.z ?? NaN) - (vertex.z ?? NaN));
    v.push((c.z ?? NaN) - (vertex.z ?? NaN));
  }
  const magnitude = Math.hypot(...u) * Math.hypot(...v);
  if (!Number.isFinite(magnitude) || magnitude <= Number.EPSILON) return null;
  const cosine = u.reduce((sum, component, index) => sum + component * v[index], 0) / magnitude;
  return Math.acos(Math.max(-1, Math.min(1, cosine))) * 180 / Math.PI;
}

export const joints = [
  { label: "左膝", indices: [23, 25, 27] },
  { label: "右膝", indices: [24, 26, 28] },
  { label: "左肘", indices: [11, 13, 15] },
  { label: "右肘", indices: [12, 14, 16] },
  { label: "左股関節", indices: [11, 23, 25] },
  { label: "右股関節", indices: [12, 24, 26] },
  { label: "左肩", indices: [23, 11, 13] },
  { label: "右肩", indices: [24, 12, 14] },
  { label: "左足関節", indices: [25, 27, 31] },
  { label: "右足関節", indices: [26, 28, 32] },
] as const;

export type Angles = Record<Dimension, (number | null)[]>;

export function measure(image: Point[], world: Point[], width: number, height: number): Angles {
  const pixels = image.map((point) => ({ x: point.x * width, y: point.y * height }));
  const at = (dimension: Dimension) => joints.map(({ indices: [a, b, c] }) => {
    const points = dimension === "2d" ? pixels : world;
    if (![a, b, c].every((index) => reliable(image[index]) &&
      (dimension === "2d" || reliable(world[index])))) return null;
    return angle(points[a], points[b], points[c], dimension);
  });
  return { "2d": at("2d"), "3d": at("3d") };
}

export function difference(model: number | null | undefined, own: number | null | undefined) {
  return model == null || own == null ? null : own - model;
}
