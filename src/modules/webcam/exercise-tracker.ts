/**
 * Bộ đếm nhịp thuần TypeScript (không phụ thuộc React / MediaPipe) cho 3 bài tập.
 * Đầu vào: 33 landmark của MediaPipe Pose (toạ độ chuẩn hoá 0..1) + kích thước khung hình.
 */
import type { ExerciseType } from "@/types/database";
import {
  EXERCISE_ELBOW_STRAIGHT_MIN_DEG,
  EXERCISE_MIN_LANDMARK_VISIBILITY,
  EXERCISE_SQUAT_CALIBRATION_MS,
  EXERCISE_THRESHOLDS,
  type ExercisePhaseThresholds,
} from "./thresholds";

export interface PoseLandmark {
  x: number;
  y: number;
  z?: number;
  visibility?: number;
}

export type Point = readonly [number, number];
export type Phase = "rest" | "peak";
export type RepEvent = "peak" | "rep" | null;

export const LM = {
  L_SHOULDER: 11, R_SHOULDER: 12,
  L_ELBOW: 13, R_ELBOW: 14,
  L_WRIST: 15, R_WRIST: 16,
  L_HIP: 23, R_HIP: 24,
  L_KNEE: 25, R_KNEE: 26,
  L_ANKLE: 27, R_ANKLE: 28,
} as const;

/** Các đoạn xương vẽ lên canvas */
export const POSE_CONNECTIONS: ReadonlyArray<readonly [number, number]> = [
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16],
  [11, 23], [12, 24], [23, 24],
  [23, 25], [25, 27], [24, 26], [26, 28],
];

// ------------------------------------------------------------------------- góc
/** Góc tại điểm b (độ, 0..180) tạo bởi 3 điểm khớp 2D a-b-c. */
export function calculateAngleDeg(a: Point, b: Point, c: Point): number {
  const v1x = a[0] - b[0], v1y = a[1] - b[1];
  const v2x = c[0] - b[0], v2y = c[1] - b[1];
  const n1 = Math.hypot(v1x, v1y), n2 = Math.hypot(v2x, v2y);
  if (n1 < 1e-9 || n2 < 1e-9) return 0;
  const cos = (v1x * v2x + v1y * v2y) / (n1 * n2);
  return (Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI;
}

/**
 * Góc nâng tay: 0° = buông thẳng, 90° = ngang vai, 180° = thẳng lên.
 * Dùng điểm ảo bên dưới vai nên KHÔNG cần thấy hông (webcam laptop thường không thấy).
 */
export function armElevationDeg(shoulder: Point, wrist: Point): number {
  return calculateAngleDeg(wrist, shoulder, [shoulder[0], shoulder[1] + 100]);
}

// ------------------------------------------------------------------ hysteresis
export class Hysteresis {
  phase: Phase = "rest";
  constructor(public readonly th: ExercisePhaseThresholds) {}

  reset(): void {
    this.phase = "rest";
  }

  /** "peak" khi vừa chạm đỉnh, "rep" khi hạ về nghỉ (+1 nhịp), còn lại null. */
  update(value: number, gate = true): RepEvent {
    if (this.phase === "rest") {
      if (gate && value >= this.th.peak && value <= (this.th.peakMax ?? Infinity)) {
        this.phase = "peak";
        return "peak";
      }
    } else if (value <= this.th.rest) {
      this.phase = "rest";
      return "rep";
    }
    return null;
  }
}

// --------------------------------------------------------------------- tracker
export type TrackerMode = "arms" | "knee" | "shoulder_drop";

export interface TrackerResult {
  exercise: ExerciseType;
  reps: number;
  targetReps: number;
  phase: Phase;
  value: number | null;
  feedback: string;
  tracking: boolean; // có thấy người / đủ khớp không
  calibrating: boolean;
  completed: boolean;
  event: RepEvent;
  mode: TrackerMode;
}

const START_HINT: Record<ExerciseType, string> = {
  overhead_reach: "Giơ hai tay lên cao qua đầu",
  shoulder_stretch: "Dang hai tay ngang vai",
  squat: "Hạ người xuống (squat)",
};
const RETURN_HINT: Record<ExerciseType, string> = {
  overhead_reach: "Hạ tay về tư thế chuẩn bị",
  shoulder_stretch: "Hạ tay về tư thế chuẩn bị",
  squat: "Đứng thẳng lên",
};

const mean = (xs: number[]) => xs.reduce((s, v) => s + v, 0) / xs.length;
const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

export class ExerciseTracker {
  reps = 0;
  private primary: Hysteresis;
  private fallback: Hysteresis;
  private mode: TrackerMode | null = null;
  private calibStart: number | null = null;
  private calibSamples: Array<[number, number]> = []; // [y vai, bề rộng vai]
  private baseline: [number, number] | null = null;

  constructor(
    public readonly exercise: ExerciseType,
    public targetReps = 10,
    private readonly calibrationMs = EXERCISE_SQUAT_CALIBRATION_MS,
    private readonly minVisibility = EXERCISE_MIN_LANDMARK_VISIBILITY,
  ) {
    this.primary = new Hysteresis(EXERCISE_THRESHOLDS[exercise]);
    this.fallback = new Hysteresis(EXERCISE_THRESHOLDS.squat_fallback);
  }

  reset(): void {
    this.reps = 0;
    this.primary.reset();
    this.fallback.reset();
    this.mode = null;
    this.calibStart = null;
    this.calibSamples = [];
    this.baseline = null;
  }

  update(
    landmarks: ReadonlyArray<PoseLandmark> | null | undefined,
    frameW: number,
    frameH: number,
    nowMs: number,
  ): TrackerResult {
    if (!landmarks || landmarks.length === 0) {
      return this.result(null, "Không thấy bạn — hãy đứng vào khung hình", { tracking: false });
    }
    const pt = (i: number): Point | null => {
      const lm = landmarks[i];
      if (!lm || (lm.visibility !== undefined && lm.visibility < this.minVisibility)) return null;
      return [lm.x * frameW, lm.y * frameH];
    };
    return this.exercise === "squat" ? this.updateSquat(pt, nowMs) : this.updateArms(pt);
  }

  // ---------------------------------------------------------------- tay
  private updateArms(pt: (i: number) => Point | null): TrackerResult {
    const elevs: number[] = [];
    const elbows: number[] = [];
    for (const [sI, eI, wI] of [
      [LM.L_SHOULDER, LM.L_ELBOW, LM.L_WRIST],
      [LM.R_SHOULDER, LM.R_ELBOW, LM.R_WRIST],
    ] as const) {
      const s = pt(sI), e = pt(eI), w = pt(wI);
      if (!s || !w) continue;
      elevs.push(armElevationDeg(s, w));
      if (e) elbows.push(calculateAngleDeg(s, e, w));
    }
    if (elevs.length === 0) return this.result(null, "Cần thấy rõ vai và cổ tay", { tracking: false });

    const value = mean(elevs);
    const gate = this.exercise !== "overhead_reach" || elbows.length === 0 || mean(elbows) >= EXERCISE_ELBOW_STRAIGHT_MIN_DEG;
    const event = this.primary.update(value, gate);
    return this.finish(this.primary, value, event, gate, "arms");
  }

  // -------------------------------------------------------------- squat
  private updateSquat(pt: (i: number) => Point | null, nowMs: number): TrackerResult {
    const shL = pt(LM.L_SHOULDER), shR = pt(LM.R_SHOULDER);

    // 1) Hiệu chỉnh ~1 giây đầu: đứng thẳng để lấy vị trí vai chuẩn
    if (!this.baseline) {
      if (!shL || !shR) return this.result(null, "Cần thấy rõ hai vai", { tracking: false });
      if (this.calibStart === null) this.calibStart = nowMs;
      this.calibSamples.push([(shL[1] + shR[1]) / 2, Math.abs(shL[0] - shR[0])]);
      if (nowMs - this.calibStart < this.calibrationMs) {
        return this.result(null, "Đứng thẳng, đang hiệu chỉnh...", { tracking: true, calibrating: true });
      }
      this.baseline = [
        median(this.calibSamples.map((s) => s[0])),
        Math.max(median(this.calibSamples.map((s) => s[1])), 1),
      ];
    }

    // 2) Ưu tiên góc gối nếu thấy đủ hông - gối - mắt cá
    const kneeAngles: number[] = [];
    for (const [hI, kI, aI] of [
      [LM.L_HIP, LM.L_KNEE, LM.L_ANKLE],
      [LM.R_HIP, LM.R_KNEE, LM.R_ANKLE],
    ] as const) {
      const h = pt(hI), k = pt(kI), a = pt(aI);
      if (h && k && a) kneeAngles.push(calculateAngleDeg(h, k, a));
    }

    let mode: TrackerMode, machine: Hysteresis, value: number;
    if (kneeAngles.length > 0) {
      mode = "knee";
      machine = this.primary;
      value = 180 - mean(kneeAngles);
    } else {
      // 3) Dự phòng webcam laptop: độ hạ toạ độ Y của 2 vai so với lúc đứng thẳng
      if (!shL || !shR) return this.result(null, "Cần thấy rõ hai vai", { tracking: false });
      const [baseY, baseW] = this.baseline;
      mode = "shoulder_drop";
      machine = this.fallback;
      value = ((shL[1] + shR[1]) / 2 - baseY) / baseW;
    }
    if (mode !== this.mode) {
      machine.reset(); // đổi nguồn đo → reset trạng thái, tránh đếm nhầm
      this.mode = mode;
    }
    return this.finish(machine, value, machine.update(value), true, mode);
  }

  // ------------------------------------------------------------- helpers
  private finish(machine: Hysteresis, value: number, event: RepEvent, gate: boolean, mode: TrackerMode): TrackerResult {
    if (event === "rep") this.reps += 1;
    const th = machine.th;
    let feedback: string;
    if (event === "rep") feedback = `+1 nhịp (${this.reps}/${this.targetReps})`;
    else if (event === "peak") feedback = "Đạt đỉnh động tác ✓";
    else if (machine.phase === "peak") feedback = RETURN_HINT[this.exercise];
    else if (value >= th.peak && !gate) feedback = "Duỗi thẳng khuỷu tay";
    else if (th.peakMax !== undefined && value > th.peakMax) feedback = "Hạ tay xuống ngang vai";
    else feedback = START_HINT[this.exercise];
    return this.result(value, feedback, { tracking: true, event, mode, phase: machine.phase });
  }

  private result(
    value: number | null,
    feedback: string,
    o: { tracking: boolean; calibrating?: boolean; event?: RepEvent; mode?: TrackerMode; phase?: Phase },
  ): TrackerResult {
    return {
      exercise: this.exercise,
      reps: this.reps,
      targetReps: this.targetReps,
      phase: o.phase ?? this.primary.phase,
      value,
      feedback,
      tracking: o.tracking,
      calibrating: o.calibrating ?? false,
      completed: this.reps >= this.targetReps,
      event: o.event ?? null,
      mode: o.mode ?? "arms",
    };
  }
}
