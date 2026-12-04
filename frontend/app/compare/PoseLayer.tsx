"use client";

import { useEffect, useRef, type RefObject } from "react";
import { detectFrame, type PoseEngine, type PoseFrame } from "./pose-engine";
import { reliable } from "./pose-math";

export default function PoseLayer({ video, source, engine, visible, mirrored, color, onFrame, onError }: {
  video: RefObject<HTMLVideoElement | null>;
  source: string;
  engine: PoseEngine | null;
  visible: boolean;
  mirrored?: boolean;
  color: string;
  onFrame: (frame: PoseFrame | null) => void;
  onError: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const latest = useRef<PoseFrame | null>(null);

  useEffect(() => {
    latest.current = null;
    onFrame(null);
    const element = video.current;
    if (!engine || !element) return;
    let analyzed = -1;
    function sample() {
      if (!element || !engine || element.seeking || element.readyState < 2 || analyzed === element.currentTime) return;
      analyzed = element.currentTime;
      try {
        latest.current = detectFrame(engine.detector, element);
        onFrame(latest.current);
      } catch {
        latest.current = null;
        onFrame(null);
        onError();
      }
    }
    const clear = () => {
      analyzed = -1;
      latest.current = null;
      onFrame(null);
    };
    for (const event of ["loadeddata", "seeked", "pause"]) element.addEventListener(event, sample);
    element.addEventListener("seeking", clear);
    sample();
    const timer = window.setInterval(() => { if (!element.paused) sample(); }, 180);
    return () => {
      window.clearInterval(timer);
      for (const event of ["loadeddata", "seeked", "pause"]) element.removeEventListener(event, sample);
      element.removeEventListener("seeking", clear);
    };
  }, [video, source, engine, onFrame, onError]);

  // A second effect keeps display settings independent of frame extraction.
  useEffect(() => {
    const layer = canvas.current;
    const element = video.current;
    const context = layer?.getContext("2d");
    if (!layer || !element || !context || !visible || !engine) return;
    let painted: PoseFrame | null | undefined;
    let id: number;
    const paint = () => {
      id = requestAnimationFrame(paint);
      const frame = latest.current;
      if (painted === frame) return;
      painted = frame;
      context.clearRect(0, 0, layer.width, layer.height);
      if (!frame) return;
      const scale = Math.min(1, 1000 / Math.max(frame.width, frame.height));
      layer.width = Math.max(1, Math.round(frame.width * scale));
      layer.height = Math.max(1, Math.round(frame.height * scale));
      const w = layer.width;
      const h = layer.height;
      const radius = Math.max(2, Math.min(w, h) * 0.008);
      context.strokeStyle = color;
      context.lineWidth = radius * 0.85;
      for (const { start, end } of engine.connections) {
        const a = frame.points[start];
        const b = frame.points[end];
        if (!reliable(a) || !reliable(b)) continue;
        context.beginPath();
        context.moveTo(a.x * w, a.y * h);
        context.lineTo(b.x * w, b.y * h);
        context.stroke();
      }
      for (const point of frame.points) {
        if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) continue;
        context.beginPath();
        context.arc(point.x * w, point.y * h, radius, 0, Math.PI * 2);
        context.fillStyle = color;
        context.strokeStyle = "#fff8e9";
        if (reliable(point)) context.fill();
        else context.stroke();
      }
    };
    paint();
    return () => cancelAnimationFrame(id);
  }, [video, source, engine, visible, color]);

  return <canvas ref={canvas} hidden={!visible || !engine} className="practice-layer"
    data-mirrored={mirrored} aria-hidden="true" />;
}
