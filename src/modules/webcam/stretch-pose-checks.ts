import { calculateAngleDeg, type PoseLandmark } from "./exercise-tracker";

/**
 * Kiểm tra tư thế giãn cơ bằng camera (chỉ các bài thân trên mà webcam laptop nhìn thấy rõ).
 * Các bài còn lại (giãn chân, xoay vai, mở ngực sau lưng...) không có kiểm tra → tính giờ bình thường.
 */
export type StretchPoseCheckId =
  | "arm-overhead-bent" // giãn cơ tay sau: khuỷu tay giơ cao, gập tay ra sau đầu
  | "cross-body-arm" // giãn vai ngang ngực: một tay vắt ngang qua ngực
  | "side-bend-overhead" // nghiêng người giãn sườn: một tay qua đầu + thân nghiêng
  | "neck-tilt"; // nghiêng cổ: tai gần vai

/** Gắn bước giãn cơ (id trong post-workout-stretches.ts) với kiểu kiểm tra tư thế */
export const STRETCH_POSE_CHECK_BY_STEP_ID: Readonly<Record<string, StretchPoseCheckId>> = {
  triceps: "arm-overhead-bent",
  "cross-body": "cross-body-arm",
  "side-bend": "side-bend-overhead",
  "neck-tilt": "neck-tilt",
};

/** Một khung hình từ camera (do ExerciseCameraPanel gửi ra) */
export interface PoseFrame {
  landmarks: PoseLandmark[] | null;
  width: number;
  height: number;
}

export type StretchPoseStatus = "ok" | "adjust" | "no_person";

export interface StretchPoseResult {
  status: StretchPoseStatus;
  /** Gợi ý chỉnh tư thế (hoặc thông báo) bằng tiếng Việt */
  hint: string;
}

const MIN_VISIBILITY = 0.5;
type P = readonly [number, number];

const LM = {
  L_EAR: 7,
  R_EAR: 8,
  L_SH: 11,
  R_SH: 12,
  L_EL: 13,
  R_EL: 14,
  L_WR: 15,
  R_WR: 16,
} as const;

function pt(frame: PoseFrame, idx: number): P | null {
  const lm = frame.landmarks?.[idx];
  if (!lm) return null;
  if (lm.visibility !== undefined && lm.visibility < MIN_VISIBILITY) return null;
  return [lm.x * frame.width, lm.y * frame.height];
}

/** Góc nghiêng (0–90°) của đường nối hai điểm so với phương ngang */
function lineTiltDeg(a: P, b: P): number {
  let dx = b[0] - a[0];
  let dy = b[1] - a[1];
  if (dx < 0) {
    dx = -dx;
    dy = -dy;
  }
  return Math.abs((Math.atan2(dy, dx) * 180) / Math.PI);
}

const OK: StretchPoseResult = { status: "ok", hint: "Đúng tư thế" };

export function evaluateStretchPose(
  checkId: StretchPoseCheckId,
  frame: PoseFrame
): StretchPoseResult {
  if (!frame.landmarks || frame.landmarks.length === 0) {
    return { status: "no_person", hint: "Không thấy bạn trong khung hình" };
  }

  if (checkId === "neck-tilt") {
    const lEar = pt(frame, LM.L_EAR);
    const rEar = pt(frame, LM.R_EAR);
    if (!lEar || !rEar) {
      return { status: "adjust", hint: "Cần thấy rõ hai tai và hai vai" };
    }
    return lineTiltDeg(lEar, rEar) >= 12
      ? OK
      : {
          status: "adjust",
          hint: "Nghiêng đầu sang một bên, đưa tai về phía vai (vai thả lỏng)",
        };
  }

  const lSh = pt(frame, LM.L_SH);
  const rSh = pt(frame, LM.R_SH);
  if (!lSh || !rSh) {
    return { status: "adjust", hint: "Cần thấy rõ hai vai trong khung hình" };
  }
  const shoulderWidth = Math.abs(lSh[0] - rSh[0]);
  if (shoulderWidth < 8) {
    return { status: "adjust", hint: "Hãy quay người đối diện camera" };
  }

  const arms = [
    { sh: lSh, el: LM.L_EL, wr: LM.L_WR },
    { sh: rSh, el: LM.R_EL, wr: LM.R_WR },
  ];

  switch (checkId) {
    case "arm-overhead-bent": {
      let straightArmUp = false;
      for (const { sh, el, wr } of arms) {
        const e = pt(frame, el);
        if (!e || e[1] >= sh[1] - 0.3 * shoulderWidth) continue; // khuỷu chưa cao hơn vai
        const w = pt(frame, wr); // bàn tay ra sau đầu thường bị che → chấp nhận thiếu
        if (!w || calculateAngleDeg(sh, e, w) <= 110) return OK;
        straightArmUp = true;
      }
      return {
        status: "adjust",
        hint: straightArmUp
          ? "Gập khuỷu tay để bàn tay ra sau đầu"
          : "Giơ một khuỷu tay lên cao, gập tay để bàn tay ra sau đầu",
      };
    }
    case "cross-body-arm": {
      const midX = (lSh[0] + rSh[0]) / 2;
      for (const { sh, wr } of arms) {
        const w = pt(frame, wr);
        if (!w) continue;
        const dx = w[0] - sh[0];
        const crossed = dx * (midX - sh[0]) > 0 && Math.abs(dx) >= 0.8 * shoulderWidth;
        const atChestLevel =
          w[1] >= sh[1] - 0.3 * shoulderWidth && w[1] <= sh[1] + 1.2 * shoulderWidth;
        if (crossed && atChestLevel) return OK;
      }
      return {
        status: "adjust",
        hint: "Đưa một tay ngang qua trước ngực, dùng tay kia kéo nhẹ vào gần ngực",
      };
    }
    case "side-bend-overhead": {
      const overhead = arms.some(({ sh, wr }) => {
        const w = pt(frame, wr);
        return !!w && w[1] < sh[1] - 0.8 * shoulderWidth;
      });
      if (!overhead) {
        return { status: "adjust", hint: "Giơ một tay lên cao qua đầu" };
      }
      return lineTiltDeg(lSh, rSh) >= 8
        ? OK
        : {
            status: "adjust",
            hint: "Nghiêng người sang bên (hông giữ yên) cho đến khi thấy căng ở sườn",
          };
    }
  }
}
