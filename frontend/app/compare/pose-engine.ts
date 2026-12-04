import type { PoseLandmarker } from "@mediapipe/tasks-vision";
import { measure, type Angles, type Point } from "./pose-math";

export type PoseFrame = {
  points: Point[];
  angles: Angles;
  width: number;
  height: number;
  time: number;
};

export async function loadPoseEngine() {
  const { FilesetResolver, PoseLandmarker } = await import("@mediapipe/tasks-vision");
  const files = await FilesetResolver.forVisionTasks("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/wasm");
  const detector = await PoseLandmarker.createFromOptions(files, {
    baseOptions: {
      modelAssetPath: "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task",
      delegate: "CPU",
    },
    runningMode: "IMAGE",
    numPoses: 1,
  });
  return { detector, connections: PoseLandmarker.POSE_CONNECTIONS };
}

export type PoseEngine = Awaited<ReturnType<typeof loadPoseEngine>>;

export function detectFrame(detector: PoseLandmarker, video: HTMLVideoElement): PoseFrame {
  const result = detector.detect(video);
  const points = result.landmarks[0] ?? [];
  const width = video.videoWidth;
  const height = video.videoHeight;
  return {
    points, width, height, time: video.currentTime,
    angles: measure(points, result.worldLandmarks[0] ?? [], width, height),
  };
}
