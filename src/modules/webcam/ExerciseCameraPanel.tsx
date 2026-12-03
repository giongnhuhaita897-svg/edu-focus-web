"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Dumbbell } from "lucide-react";
import type { PoseLandmarker } from "@mediapipe/tasks-vision";
import type { ExerciseType } from "@/types/database";
import {
  playGentleAlertTone,
  type CameraPrivacyMode,
} from "@/modules/webcam/face-canvas-renderer";
import {
  PREFERRED_CAMERA_STORAGE_KEY,
  pickPreferredCameraDeviceId,
  resolveWasmRoot,
  runAsyncWithFilteredMediaPipeLogs,
  runWithFilteredMediaPipeLogs,
} from "@/modules/webcam/face-landmarker-loader";
import {
  ExerciseTracker,
  POSE_CONNECTIONS,
  type Phase,
  type PoseLandmark,
} from "@/modules/webcam/exercise-tracker";
import { POSE_LANDMARKER_ASSETS } from "@/modules/webcam/thresholds";
import type { PoseFrame } from "@/modules/webcam/stretch-pose-checks";

export interface ExerciseCameraPanelProps {
  exercise: ExerciseType;
  exerciseName: string;
  trackingNote: string;
  targetReps: number;
  /** Số nhịp hiện tại (do trang cha giữ, để nút "+1 nhịp" / "Đặt lại 0" vẫn hoạt động) */
  reps: number;
  onRepsChange: (reps: number) => void;
  /** Gọi khi đủ targetReps — trang cha nối với recordExerciseSessionInState để lưu hồ sơ */
  onTargetReached?: () => void;
  privacyMode: CameraPrivacyMode;
  /** Hiển thị ở ô "Pha Nghỉ Pomodoro" */
  breakMinutes: number;
  /** false khi Tab 2 đang ẩn → tự tắt camera để không tranh camera với Tab 1 */
  active?: boolean;
  /** Nhận từng khung hình khớp xương (dùng cho giãn cơ có camera) */
  onPoseFrame?: (frame: PoseFrame) => void;
  /** true khi đang giãn cơ: vẫn vẽ khung xương nhưng KHÔNG đếm nhịp (tránh đếm nhầm động tác giãn) */
  countingPaused?: boolean;
}

const ACCENT_OK = "#10B981";
const ACCENT_WARN = "#F59E0B";
const PAUSED_FEEDBACK = "Đang giãn cơ: tạm dừng đếm nhịp";
const SKELETON_JOINTS = new Set<number>(POSE_CONNECTIONS.flat());

async function isAssetAvailable(url: string): Promise<boolean> {
  if (typeof window === "undefined" || typeof window.fetch !== "function") {
    return false;
  }
  try {
    const res = await window.fetch(url, { method: "HEAD" });
    return res.ok;
  } catch {
    return false;
  }
}

/** Ưu tiên camera laptop thật, tránh camera ảo (dùng lại helper của dự án). */
async function openPreferredCamera(): Promise<MediaStream> {
  const base = { width: { ideal: 960 }, height: { ideal: 540 } };
  // Phải xin quyền trước thì enumerateDevices mới có nhãn (label) để lọc.
  let stream = await navigator.mediaDevices.getUserMedia({
    video: base,
    audio: false,
  });
  try {
    const devices = (await navigator.mediaDevices.enumerateDevices())
      .filter((d) => d.kind === "videoinput")
      .map((d) => ({ deviceId: d.deviceId, label: d.label }));
    let saved: string | null = null;
    try {
      saved = window.localStorage.getItem(PREFERRED_CAMERA_STORAGE_KEY);
    } catch {
      saved = null;
    }
    const preferred = pickPreferredCameraDeviceId(devices, saved);
    const currentId = stream.getVideoTracks()[0]?.getSettings().deviceId;
    if (preferred && preferred !== currentId) {
      const better = await navigator.mediaDevices.getUserMedia({
        video: { ...base, deviceId: { exact: preferred } },
        audio: false,
      });
      stream.getTracks().forEach((t) => t.stop());
      stream = better;
    }
  } catch {
    /* giữ camera mặc định nếu không chọn lại được */
  }
  return stream;
}

/** Mô hình Pose nhẹ nhất: ưu tiên file cục bộ, tự dự phòng sang CDN / CPU. */
async function createPoseLandmarker(): Promise<PoseLandmarker> {
  const vision = await import("@mediapipe/tasks-vision");
  const [hasLocalModel, wasmRoot] = await Promise.all([
    isAssetAvailable(POSE_LANDMARKER_ASSETS.localModelPath),
    resolveWasmRoot(),
  ]);
  const modelPath = hasLocalModel
    ? POSE_LANDMARKER_ASSETS.localModelPath
    : POSE_LANDMARKER_ASSETS.cdnModelPath;

  const createWithPaths = (
    resolvedWasmRoot: string,
    resolvedModelPath: string,
    delegate: "GPU" | "CPU"
  ): Promise<PoseLandmarker> =>
    runAsyncWithFilteredMediaPipeLogs(async () => {
      const fileset = await vision.FilesetResolver.forVisionTasks(
        resolvedWasmRoot
      );
      return vision.PoseLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: resolvedModelPath, delegate },
        runningMode: "VIDEO",
        numPoses: 1,
      });
    });

  try {
    return await createWithPaths(wasmRoot, modelPath, "GPU");
  } catch {
    try {
      return await createWithPaths(wasmRoot, modelPath, "CPU");
    } catch {
      return await createWithPaths(
        wasmRoot,
        POSE_LANDMARKER_ASSETS.cdnModelPath,
        "CPU"
      );
    }
  }
}

export function ExerciseCameraPanel({
  exercise,
  exerciseName,
  trackingNote,
  targetReps,
  reps,
  onRepsChange,
  onTargetReached,
  privacyMode,
  breakMinutes,
  active = true,
  onPoseFrame,
  countingPaused = false,
}: ExerciseCameraPanelProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const landmarkerRef = useRef<PoseLandmarker | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number>(0);
  const lastVideoTimeRef = useRef(-1);
  const trackerRef = useRef<ExerciseTracker>(
    new ExerciseTracker(exercise, targetReps)
  );

  // Giá trị "mới nhất" cho vòng lặp requestAnimationFrame (tránh closure cũ)
  const privacyRef = useRef(privacyMode);
  const repsRef = useRef(reps);
  const onRepsChangeRef = useRef(onRepsChange);
  const onTargetReachedRef = useRef(onTargetReached);
  const onPoseFrameRef = useRef(onPoseFrame);
  const pausedRef = useRef(countingPaused);
  const reachedRef = useRef(false);

  const [running, setRunning] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>("");
  const [hud, setHud] = useState<{
    feedback: string;
    tracking: boolean;
    phase: Phase;
  }>({ feedback: "", tracking: true, phase: "rest" });

  useEffect(() => {
    privacyRef.current = privacyMode;
  }, [privacyMode]);
  useEffect(() => {
    repsRef.current = reps;
  }, [reps]);
  useEffect(() => {
    onRepsChangeRef.current = onRepsChange;
    onTargetReachedRef.current = onTargetReached;
    onPoseFrameRef.current = onPoseFrame;
    pausedRef.current = countingPaused;
  });

  // Đổi bài tập / mục tiêu → bộ đếm mới (sạch trạng thái Hysteresis)
  useEffect(() => {
    trackerRef.current = new ExerciseTracker(exercise, targetReps);
    setHud({ feedback: "", tracking: true, phase: "rest" });
  }, [exercise, targetReps]);

  // Đủ targetReps (đếm tự động hoặc bấm +1): âm thanh chúc mừng nhẹ + lưu hồ sơ
  useEffect(() => {
    if (targetReps > 0 && reps >= targetReps) {
      if (!reachedRef.current) {
        reachedRef.current = true;
        [660, 880, 1100].forEach((freq, i) => {
          window.setTimeout(() => playGentleAlertTone(freq, 160), i * 180);
        });
        onTargetReachedRef.current?.();
      }
    } else {
      reachedRef.current = false;
    }
  }, [reps, targetReps]);

  const draw = useCallback(
    (landmarks: PoseLandmark[] | null, tracking: boolean) => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas) return;
      const w = video.videoWidth;
      const h = video.videoHeight;
      if (!w || !h) return;
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const mode = privacyRef.current;
      const accent = tracking ? ACCENT_OK : ACCENT_WARN;
      ctx.clearRect(0, 0, w, h);

      if (mode === "standard") {
        ctx.save();
        ctx.translate(w, 0);
        ctx.scale(-1, 1); // soi gương cho dễ tập
        ctx.drawImage(video, 0, 0, w, h);
        ctx.restore();
      } else {
        // Ẩn mặt / Tối giản: không bao giờ hiện hình ảnh camera
        ctx.fillStyle = "#0F172A";
        ctx.fillRect(0, 0, w, h);
      }

      if (mode === "minimal") {
        // Chỉ hiện trạng thái: vòng tròn đổi màu theo việc có đang theo dõi được không
        const radius = Math.min(w, h) * 0.2;
        ctx.beginPath();
        ctx.arc(w / 2, h / 2, radius, 0, Math.PI * 2);
        ctx.strokeStyle = accent;
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(w / 2, h / 2, radius * 0.68, 0, Math.PI * 2);
        ctx.fillStyle = `${accent}22`;
        ctx.fill();
        return;
      }

      if (!landmarks) return;
      const X = (lm: PoseLandmark) => (1 - lm.x) * w; // lật theo gương
      const Y = (lm: PoseLandmark) => lm.y * h;
      const ok = (lm?: PoseLandmark) => !!lm && (lm.visibility ?? 1) >= 0.5;

      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.lineWidth = mode === "skeleton_only" ? 3 : 2.2;
      ctx.strokeStyle = mode === "skeleton_only" ? accent : `${accent}CC`;
      for (const [a, b] of POSE_CONNECTIONS) {
        const pa = landmarks[a];
        const pb = landmarks[b];
        if (!ok(pa) || !ok(pb)) continue;
        ctx.beginPath();
        ctx.moveTo(X(pa), Y(pa));
        ctx.lineTo(X(pb), Y(pb));
        ctx.stroke();
      }
      ctx.fillStyle = "#FFFFFF";
      SKELETON_JOINTS.forEach((i) => {
        const p = landmarks[i];
        if (!ok(p)) return;
        ctx.beginPath();
        ctx.arc(X(p), Y(p), 4, 0, Math.PI * 2);
        ctx.fill();
      });
    },
    []
  );

  const loop = useCallback(() => {
    const video = videoRef.current;
    const landmarker = landmarkerRef.current;
    if (!video || !landmarker) return;

    if (video.readyState >= 2 && video.currentTime !== lastVideoTimeRef.current) {
      lastVideoTimeRef.current = video.currentTime;
      const now = performance.now();
      const out = runWithFilteredMediaPipeLogs(() =>
        landmarker.detectForVideo(video, now)
      );
      const lms = (out.landmarks[0] as PoseLandmark[] | undefined) ?? null;
      onPoseFrameRef.current?.({
        landmarks: lms,
        width: video.videoWidth,
        height: video.videoHeight,
      });
      if (pausedRef.current) {
        const seen = lms !== null;
        setHud((prev) =>
          prev.feedback === PAUSED_FEEDBACK && prev.tracking === seen
            ? prev
            : { feedback: PAUSED_FEEDBACK, tracking: seen, phase: "rest" }
        );
        draw(lms, seen);
      } else {
        const res = trackerRef.current.update(
          lms,
          video.videoWidth,
          video.videoHeight,
          now
        );

        if (res.event === "rep") {
          repsRef.current += 1;
          onRepsChangeRef.current(repsRef.current);
        }
        setHud((prev) =>
          prev.feedback === res.feedback &&
          prev.tracking === res.tracking &&
          prev.phase === res.phase
            ? prev
            : { feedback: res.feedback, tracking: res.tracking, phase: res.phase }
        );
        draw(lms, res.tracking);
      }
    }
    rafRef.current = requestAnimationFrame(loop);
  }, [draw]);

  const stop = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    landmarkerRef.current?.close();
    landmarkerRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    const canvas = canvasRef.current;
    canvas?.getContext("2d")?.clearRect(0, 0, canvas.width, canvas.height);
    setRunning(false);
    setHud({ feedback: "", tracking: true, phase: "rest" });
  }, []);

  const start = useCallback(async () => {
    setError("");
    setLoading(true);
    try {
      const stream = await openPreferredCamera();
      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) throw new Error("Không tìm thấy khung video.");
      video.srcObject = stream;
      await video.play();
      landmarkerRef.current = await createPoseLandmarker();
      trackerRef.current.reset();
      lastVideoTimeRef.current = -1;
      setRunning(true);
      rafRef.current = requestAnimationFrame(loop);
    } catch (e) {
      stop();
      setError(
        e instanceof Error
          ? `Không bật được camera hoặc tải mô hình Pose: ${e.message}`
          : "Không bật được camera hoặc tải mô hình Pose."
      );
    } finally {
      setLoading(false);
    }
  }, [loop, stop]);

  // Tab 2 bị ẩn → tắt camera; rời trang → dọn dẹp
  useEffect(() => {
    if (!active) stop();
  }, [active, stop]);
  useEffect(() => stop, [stop]);

  const amplitudeLabel = !running
    ? reps > 0
      ? "Biên độ chuẩn ✓"
      : "Chờ khởi động"
    : !hud.tracking
    ? "Chưa thấy bạn"
    : hud.phase === "peak"
    ? "Biên độ chuẩn ✓"
    : "Đang theo dõi";

  return (
    <div className="relative aspect-video w-full rounded-2xl bg-slate-900 text-white p-6 flex flex-col justify-between border border-slate-800 overflow-hidden">
      {/* video chỉ là nguồn ảnh; hình hiển thị do canvas vẽ theo Chế độ Quyền riêng tư */}
      <video ref={videoRef} playsInline muted className="hidden" />
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="absolute inset-0 h-full w-full object-cover"
      />

      <div className="relative flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-slate-800/90 text-emerald-400 border border-slate-700">
          <span
            className="w-2 h-2 rounded-full bg-emerald-400"
            aria-hidden="true"
          />
          Pose Tracking: Theo dõi khớp vai &amp; cánh tay
        </span>
        <span className="px-3 py-1 rounded-full text-xs font-semibold bg-slate-800/90 text-emerald-300 border border-slate-700">
          Bài tập: {exerciseName}
        </span>
      </div>

      <div className="relative my-auto text-center space-y-2 max-w-md mx-auto">
        {!running && (
          <>
            <Dumbbell
              className="w-10 h-10 text-emerald-400 mx-auto"
              aria-hidden={true}
            />
            <p className="text-base font-bold">
              Khu vực hiển thị Webcam Đếm nhịp Thể dục
            </p>
            <p className="text-xs text-slate-300 leading-relaxed">
              {trackingNote}
            </p>
            <button
              type="button"
              onClick={start}
              disabled={loading}
              className="mt-1 inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-edtech-success hover:bg-emerald-600 disabled:opacity-60 text-white text-xs font-bold shadow-sm transition-colors"
            >
              {loading ? "Đang tải mô hình Pose..." : "Bật camera đếm nhịp"}
            </button>
            {error && (
              <p role="alert" className="text-xs font-semibold text-red-300">
                {error}
              </p>
            )}
          </>
        )}
      </div>

      {running && (
        <div className="relative mb-3 flex items-center justify-between gap-3">
          <p
            aria-live="polite"
            className="px-3 py-1.5 rounded-xl bg-slate-900/80 border border-slate-700 text-sm font-bold text-emerald-300"
          >
            {hud.feedback || "Đang theo dõi..."}
          </p>
          <button
            type="button"
            onClick={stop}
            className="px-3 py-1.5 rounded-xl bg-slate-800/90 hover:bg-slate-700 text-xs font-semibold text-slate-200 border border-slate-700 transition-colors"
          >
            Tắt camera
          </button>
        </div>
      )}

      <div className="relative grid grid-cols-3 gap-2 text-center text-xs">
        <div className="p-2.5 rounded-xl bg-slate-800/80 border border-slate-700">
          <p className="text-slate-400">Số nhịp hoàn thành</p>
          <p className="mt-0.5 font-bold text-emerald-400">
            {reps} / {targetReps} nhịp
          </p>
        </div>
        <div className="p-2.5 rounded-xl bg-slate-800/80 border border-slate-700">
          <p className="text-slate-400">Độ chuẩn biên độ</p>
          <p className="mt-0.5 font-bold text-white">{amplitudeLabel}</p>
        </div>
        <div className="p-2.5 rounded-xl bg-slate-800/80 border border-slate-700">
          <p className="text-slate-400">Pha Nghỉ Pomodoro</p>
          <p className="mt-0.5 font-bold text-blue-300">{breakMinutes} phút</p>
        </div>
      </div>
    </div>
  );
}
