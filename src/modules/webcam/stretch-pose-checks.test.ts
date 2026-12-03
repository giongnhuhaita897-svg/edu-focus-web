import { describe, expect, it } from "vitest";
import type { PoseLandmark } from "./exercise-tracker";
import {
  STRETCH_POSE_CHECK_BY_STEP_ID,
  evaluateStretchPose,
  type PoseFrame,
} from "./stretch-pose-checks";
import { POST_WORKOUT_STRETCHES } from "./post-workout-stretches";

const W = 640;
const H = 480;

/** points: chỉ số landmark → [x, y] chuẩn hoá. Khớp không nêu tên có visibility = 0 */
function frameOf(points: Record<number, [number, number]>): PoseFrame {
  const landmarks: PoseLandmark[] = Array.from({ length: 33 }, () => ({ x: 0, y: 0, visibility: 0 }));
  for (const [i, [x, y]] of Object.entries(points)) landmarks[Number(i)] = { x, y, visibility: 0.99 };
  return { landmarks, width: W, height: H };
}

const SHOULDERS = { 11: [0.4, 0.4] as [number, number], 12: [0.6, 0.4] as [number, number] };

describe("evaluateStretchPose", () => {
  it("không thấy người → no_person", () => {
    expect(evaluateStretchPose("neck-tilt", { landmarks: null, width: W, height: H }).status).toBe("no_person");
  });

  it("nghiêng cổ: tai ngang → chưa đúng, tai lệch ≥ 12° → đúng", () => {
    const flat = frameOf({ ...SHOULDERS, 7: [0.45, 0.2], 8: [0.55, 0.2] });
    const tilted = frameOf({ ...SHOULDERS, 7: [0.45, 0.17], 8: [0.55, 0.23] });
    expect(evaluateStretchPose("neck-tilt", flat).status).toBe("adjust");
    expect(evaluateStretchPose("neck-tilt", tilted).status).toBe("ok");
  });

  it("vai ngang ngực: tay buông → chưa đúng; tay vắt ngang qua ngực → đúng", () => {
    const hanging = frameOf({ ...SHOULDERS, 13: [0.4, 0.55], 15: [0.4, 0.7] });
    const crossed = frameOf({ ...SHOULDERS, 13: [0.5, 0.45], 15: [0.62, 0.45] });
    expect(evaluateStretchPose("cross-body-arm", hanging).status).toBe("adjust");
    expect(evaluateStretchPose("cross-body-arm", crossed).status).toBe("ok");
  });

  it("giãn cơ tay sau: tay giơ thẳng chưa đúng (gợi ý gập khuỷu); khuỷu cao + gập tay → đúng", () => {
    const straight = frameOf({ ...SHOULDERS, 13: [0.4, 0.25], 15: [0.4, 0.1] });
    const bent = frameOf({ ...SHOULDERS, 13: [0.38, 0.28], 15: [0.46, 0.22] });
    const noWrist = frameOf({ ...SHOULDERS, 13: [0.38, 0.28] }); // bàn tay bị che sau đầu
    const straightResult = evaluateStretchPose("arm-overhead-bent", straight);
    expect(straightResult.status).toBe("adjust");
    expect(straightResult.hint).toContain("Gập khuỷu");
    expect(evaluateStretchPose("arm-overhead-bent", bent).status).toBe("ok");
    expect(evaluateStretchPose("arm-overhead-bent", noWrist).status).toBe("ok");
    expect(evaluateStretchPose("arm-overhead-bent", frameOf({ ...SHOULDERS })).status).toBe("adjust");
  });

  it("nghiêng sườn: cần tay qua đầu VÀ thân nghiêng", () => {
    const armOnly = frameOf({ ...SHOULDERS, 13: [0.4, 0.25], 15: [0.4, 0.1] });
    const bendOnly = frameOf({ 11: [0.4, 0.43], 12: [0.6, 0.37] });
    const both = frameOf({ 11: [0.4, 0.43], 12: [0.6, 0.37], 13: [0.4, 0.28], 15: [0.4, 0.1] });
    expect(evaluateStretchPose("side-bend-overhead", armOnly).hint).toContain("Nghiêng người");
    expect(evaluateStretchPose("side-bend-overhead", bendOnly).hint).toContain("Giơ một tay");
    expect(evaluateStretchPose("side-bend-overhead", both).status).toBe("ok");
  });

  it("thiếu vai → nhắc đứng vào khung hình", () => {
    expect(evaluateStretchPose("cross-body-arm", frameOf({ 15: [0.5, 0.5] })).status).toBe("adjust");
  });
});

describe("STRETCH_POSE_CHECK_BY_STEP_ID", () => {
  it("chỉ trỏ tới các bước có thật trong bộ giãn cơ", () => {
    const allIds = new Set(Object.values(POST_WORKOUT_STRETCHES).flatMap((r) => r.steps.map((s) => s.id)));
    for (const id of Object.keys(STRETCH_POSE_CHECK_BY_STEP_ID)) expect(allIds.has(id)).toBe(true);
  });
});
