"use client";

import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MutableRefObject,
} from "react";
import { CheckCircle2, Pause, Play, SkipForward, X } from "lucide-react";
import type { ExerciseType } from "@/types/database";
import { playGentleAlertTone } from "./face-canvas-renderer";
import {
  STRETCH_SAFETY_NOTE,
  formatClock,
  getRoutineTotalSeconds,
  getStepTotalSeconds,
  getStretchRoutine,
} from "./post-workout-stretches";
import {
  STRETCH_POSE_CHECK_BY_STEP_ID,
  evaluateStretchPose,
  type PoseFrame,
  type StretchPoseResult,
} from "./stretch-pose-checks";

export interface PostWorkoutStretchPanelProps {
  exercise: ExerciseType;
  exerciseName: string;
  /** Đóng / bỏ qua phần giãn cơ */
  onClose: () => void;
  /**
   * Cầu nối với camera: trang cha truyền cùng một ref cho ExerciseCameraPanel (onPoseFrame)
   * để thẻ này nhận từng khung hình khớp xương, kiểm tra tư thế và chỉ tính giờ khi đúng.
   * Không truyền ref → thẻ chạy như đồng hồ bình thường.
   */
  poseListenerRef?: MutableRefObject<((frame: PoseFrame) => void) | null>;
}

/** Quá thời gian này không nhận được khung hình thì coi như camera đã tắt */
const CAMERA_STALE_MS = 1500;

/**
 * Thẻ "Giãn cơ sau tập": hiện ngay sau mỗi lần lưu phiên vận động.
 * Dẫn từng động tác giãn cơ cơ bản kèm đồng hồ đếm giây, tự nhắc đổi bên.
 * Khi camera đang bật, các bài thân trên chỉ được tính giờ lúc bạn giữ đúng tư thế.
 * Trang cha nên đặt `key` khác nhau cho mỗi phiên để thẻ bắt đầu lại từ đầu.
 */
export function PostWorkoutStretchPanel({
  exercise,
  exerciseName,
  onClose,
  poseListenerRef,
}: PostWorkoutStretchPanelProps) {
  const routine = getStretchRoutine(exercise);
  const steps = routine.steps;

  const [stepIndex, setStepIndex] = useState(0);
  const [elapsed, setElapsed] = useState(0); // số giây ĐÃ TÍNH trong bước hiện tại
  const [running, setRunning] = useState(false);
  const [finished, setFinished] = useState(false);

  // --- Camera ---
  const [useCamera, setUseCamera] = useState(true);
  const [cameraLive, setCameraLive] = useState(false);
  const [pose, setPose] = useState<StretchPoseResult | null>(null);

  const step = steps[stepIndex];
  const stepTotal = getStepTotalSeconds(step);
  const checkId = STRETCH_POSE_CHECK_BY_STEP_ID[step.id];

  // Giá trị "mới nhất" cho callback khung hình / đồng hồ (tránh closure cũ)
  const stepIdRef = useRef(step.id);
  const useCameraRef = useRef(useCamera);
  const poseOkRef = useRef(false);
  const lastFrameAtRef = useRef(0);

  useEffect(() => {
    stepIdRef.current = step.id;
    poseOkRef.current = false; // sang bước mới: chờ khung hình kế tiếp đánh giá lại
    setPose(null);
  }, [step.id]);
  useEffect(() => {
    useCameraRef.current = useCamera;
  }, [useCamera]);

  // Nhận khung hình từ camera → đánh giá tư thế của bước hiện tại
  const handleFrame = useCallback((frame: PoseFrame) => {
    lastFrameAtRef.current = Date.now();
    const id = STRETCH_POSE_CHECK_BY_STEP_ID[stepIdRef.current];
    if (!id) {
      poseOkRef.current = true;
      return;
    }
    const result = evaluateStretchPose(id, frame);
    poseOkRef.current = result.status === "ok";
    setPose((prev) =>
      prev && prev.status === result.status && prev.hint === result.hint
        ? prev
        : result
    );
  }, []);

  useEffect(() => {
    if (!poseListenerRef) return;
    poseListenerRef.current = handleFrame;
    return () => {
      if (poseListenerRef.current === handleFrame) {
        poseListenerRef.current = null;
      }
    };
  }, [poseListenerRef, handleFrame]);

  // Camera đang gửi khung hình hay không (cập nhật mỗi giây)
  useEffect(() => {
    const id = window.setInterval(
      () => setCameraLive(Date.now() - lastFrameAtRef.current < CAMERA_STALE_MS),
      1000
    );
    return () => window.clearInterval(id);
  }, []);

  // Đồng hồ 1 giây: có camera + bài có kiểm tra tư thế → chỉ tính giờ khi đúng tư thế
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      const guided =
        useCameraRef.current &&
        Boolean(STRETCH_POSE_CHECK_BY_STEP_ID[stepIdRef.current]) &&
        Date.now() - lastFrameAtRef.current < CAMERA_STALE_MS;
      if (guided && !poseOkRef.current) return; // chưa đúng tư thế → giữ nguyên giờ
      setElapsed((e) => e + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, stepIndex]);

  // Hết giờ một bước → bước kế tiếp (hoặc hoàn thành)
  useEffect(() => {
    if (!running || elapsed < stepTotal) return;
    playGentleAlertTone(880, 140);
    if (stepIndex + 1 < steps.length) {
      setStepIndex(stepIndex + 1);
      setElapsed(0);
    } else {
      setRunning(false);
      setFinished(true);
    }
  }, [elapsed, stepTotal, running, stepIndex, steps.length]);

  // Nhắc đổi bên giữa bước
  useEffect(() => {
    if (running && step.bothSides && elapsed === step.seconds) {
      playGentleAlertTone(660, 110);
    }
  }, [elapsed, running, step.bothSides, step.seconds]);

  const skipStep = () => {
    if (stepIndex + 1 < steps.length) {
      setStepIndex(stepIndex + 1);
      setElapsed(0);
    } else {
      setRunning(false);
      setFinished(true);
    }
  };

  const routineTotal = getRoutineTotalSeconds(routine);
  const doneBefore = steps
    .slice(0, stepIndex)
    .reduce((sum, s) => sum + getStepTotalSeconds(s), 0);
  const progressPercent = finished
    ? 100
    : Math.min(100, Math.round(((doneBefore + elapsed) / routineTotal) * 100));

  const onSecondSide = step.bothSides && elapsed >= step.seconds;
  const segmentRemaining = step.bothSides
    ? onSecondSide
      ? stepTotal - elapsed
      : step.seconds - elapsed
    : stepTotal - elapsed;
  const sideLabel = !step.bothSides
    ? "Giữ yên và thở đều"
    : onSecondSide
    ? "Đổi sang bên trái"
    : "Bên phải";

  // Dòng trạng thái camera dưới đồng hồ
  const guided = cameraLive && useCamera && Boolean(checkId);
  let cameraNote: { tone: "ok" | "warn" | "info"; text: string };
  if (!cameraLive) {
    cameraNote = {
      tone: "info",
      text: "Bật camera ở khung phía trên để được hướng dẫn tư thế (không bắt buộc).",
    };
  } else if (!checkId) {
    cameraNote = {
      tone: "info",
      text: "Bài này camera chưa kiểm tra được — tính giờ bình thường.",
    };
  } else if (!useCamera) {
    cameraNote = { tone: "info", text: "Đang tính giờ bình thường (đã tắt kiểm tra bằng camera)." };
  } else if (!pose) {
    cameraNote = { tone: "info", text: "Camera đang quan sát tư thế của bạn..." };
  } else if (pose.status === "ok") {
    cameraNote = { tone: "ok", text: "✓ Đúng tư thế — đang tính giờ" };
  } else if (pose.status === "no_person") {
    cameraNote = { tone: "warn", text: `${pose.hint} — tạm dừng tính giờ` };
  } else {
    cameraNote = { tone: "warn", text: `Chỉnh tư thế: ${pose.hint}` };
  }
  const noteClass =
    cameraNote.tone === "ok"
      ? "bg-emerald-50 border-emerald-200 text-edtech-success"
      : cameraNote.tone === "warn"
      ? "bg-amber-50 border-amber-200 text-amber-700"
      : "bg-slate-50 border-edtech-border text-edtech-muted";

  return (
    <section
      aria-label="Giãn cơ sau tập"
      className="p-5 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-edtech-text">
            Giãn cơ sau tập • {exerciseName}
          </h3>
          <p className="mt-0.5 text-xs text-edtech-muted">
            {routine.focus} • khoảng {formatClock(routineTotal)} phút
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Bỏ qua phần giãn cơ"
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-edtech-muted text-xs font-semibold border border-edtech-border transition-colors"
        >
          <X className="w-3.5 h-3.5" aria-hidden={true} />
          <span>{finished ? "Đóng" : "Bỏ qua"}</span>
        </button>
      </div>

      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progressPercent}
        aria-label="Tiến độ giãn cơ"
        className="h-1.5 w-full rounded-full bg-emerald-100 overflow-hidden"
      >
        <div
          className="h-full rounded-full bg-edtech-success transition-all"
          style={{ width: `${progressPercent}%` }}
        />
      </div>

      {finished ? (
        <div
          role="status"
          className="p-4 rounded-xl bg-white border border-emerald-200 flex items-start gap-2.5"
        >
          <CheckCircle2
            className="w-5 h-5 text-edtech-success shrink-0 mt-0.5"
            aria-hidden={true}
          />
          <p className="text-sm text-edtech-text leading-relaxed">
            <strong>Hoàn thành giãn cơ!</strong> Cơ thể đã thả lỏng. Nhấn Đóng để
            tiếp tục đếm nhịp, uống chút nước và quay lại học khi sẵn sàng nhé.
          </p>
        </div>
      ) : (
        <div className="p-4 rounded-xl bg-white border border-emerald-200 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div aria-live="polite">
              <p className="text-xs font-semibold text-edtech-muted">
                Động tác {stepIndex + 1} / {steps.length}
              </p>
              <p className="mt-0.5 text-base font-bold text-edtech-text">
                {step.name}
              </p>
            </div>
            <div className="text-right shrink-0">
              <p className="text-2xl font-bold tabular-nums text-edtech-success">
                {formatClock(segmentRemaining)}
              </p>
              {running || elapsed > 0 ? (
                <p className="text-xs font-semibold text-edtech-muted">
                  {sideLabel}
                </p>
              ) : (
                step.bothSides && (
                  <p className="text-xs font-semibold text-edtech-muted">
                    Mỗi bên {step.seconds} giây
                  </p>
                )
              )}
            </div>
          </div>

          <p className="text-xs text-edtech-text leading-relaxed">
            {step.instruction}
          </p>

          <p
            role="status"
            aria-live="polite"
            className={`px-3 py-2 rounded-xl border text-xs font-semibold ${noteClass}`}
          >
            {cameraNote.text}
          </p>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setRunning((r) => !r)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-edtech-success hover:bg-emerald-600 text-white text-xs font-bold shadow-sm transition-colors"
            >
              {running ? (
                <>
                  <Pause className="w-4 h-4" aria-hidden={true} />
                  <span>Tạm dừng</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4" aria-hidden={true} />
                  <span>
                    {stepIndex === 0 && elapsed === 0
                      ? "Bắt đầu giãn cơ"
                      : "Tiếp tục"}
                  </span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={skipStep}
              className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-edtech-muted text-xs font-semibold border border-edtech-border transition-colors"
            >
              <SkipForward className="w-4 h-4" aria-hidden={true} />
              <span>Bỏ qua động tác</span>
            </button>
            {cameraLive && checkId && (
              <label className="ml-auto inline-flex items-center gap-1.5 text-xs font-semibold text-edtech-muted cursor-pointer">
                <input
                  type="checkbox"
                  checked={useCamera}
                  onChange={(e) => setUseCamera(e.target.checked)}
                />
                Dùng camera kiểm tra tư thế
              </label>
            )}
          </div>
          {guided && pose?.status !== "ok" && running && (
            <p className="text-xs text-edtech-muted">
              Giờ chỉ chạy khi bạn giữ đúng tư thế. Có thể tắt kiểm tra ở ô bên cạnh nếu camera nhận chưa chuẩn.
            </p>
          )}
        </div>
      )}

      <ol className="flex flex-wrap gap-1.5" aria-label="Danh sách động tác giãn cơ">
        {steps.map((s, i) => {
          const isDone = finished || i < stepIndex;
          const isCurrent = !finished && i === stepIndex;
          return (
            <li
              key={s.id}
              aria-current={isCurrent ? "step" : undefined}
              className={`px-2.5 py-1 rounded-full text-xs font-semibold border ${
                isDone
                  ? "bg-emerald-100 text-edtech-success border-emerald-200"
                  : isCurrent
                  ? "bg-white text-edtech-text border-edtech-success"
                  : "bg-white text-edtech-muted border-edtech-border"
              }`}
            >
              {isDone ? "✓ " : ""}
              {s.name}
            </li>
          );
        })}
      </ol>

      <p className="text-xs text-edtech-muted leading-relaxed">
        {STRETCH_SAFETY_NOTE}
      </p>
    </section>
  );
}
