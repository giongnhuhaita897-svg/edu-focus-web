import { describe, expect, it } from "vitest";
import { ExerciseTracker, Hysteresis, calculateAngleDeg, type PoseLandmark } from "./exercise-tracker";

const W = 640, H = 480;

/** Khớp không nêu tên có visibility = 0 */
function makeLms(points: Record<number, [number, number]>): PoseLandmark[] {
  const lms: PoseLandmark[] = Array.from({ length: 33 }, () => ({ x: 0, y: 0, visibility: 0 }));
  for (const [i, [x, y]] of Object.entries(points)) lms[Number(i)] = { x, y, visibility: 0.99 };
  return lms;
}

const arms = (wristY: number, elbowY: number) =>
  makeLms({
    11: [0.4, 0.4], 12: [0.6, 0.4],
    13: [0.4, elbowY], 14: [0.6, elbowY],
    15: [0.4, wristY], 16: [0.6, wristY],
  });

const armsSide = (dx: number) =>
  makeLms({
    11: [0.4, 0.4], 12: [0.6, 0.4],
    13: [0.4 - dx / 2, 0.4], 14: [0.6 + dx / 2, 0.4],
    15: [0.4 - dx, 0.4], 16: [0.6 + dx, 0.4],
  });

describe("calculateAngleDeg", () => {
  it("tính góc cơ bản", () => {
    expect(calculateAngleDeg([1, 0], [0, 0], [0, 1])).toBeCloseTo(90);
    expect(calculateAngleDeg([1, 0], [0, 0], [-1, 0])).toBeCloseTo(180);
    expect(calculateAngleDeg([0, 0], [0, 0], [1, 0])).toBe(0); // điểm trùng, không lỗi
  });
});

describe("Hysteresis", () => {
  it("phải đạt đỉnh rồi hạ về nghỉ mới +1", () => {
    const m = new Hysteresis({ peak: 150, rest: 50 });
    expect(m.update(100)).toBeNull();
    expect(m.update(155)).toBe("peak");
    expect(m.update(100)).toBeNull(); // chưa về nghỉ → chưa +1 (chống đếm đúp)
    expect(m.update(40)).toBe("rep");
  });
});

describe("ExerciseTracker", () => {
  it("overhead_reach đếm đủ nhịp", () => {
    const t = new ExerciseTracker("overhead_reach", 3);
    for (let i = 0; i < 3; i++) {
      t.update(arms(0.8, 0.6), W, H, 0);
      expect(t.update(arms(0.05, 0.22), W, H, 0).event).toBe("peak");
      t.update(arms(0.8, 0.6), W, H, 0);
    }
    const r = t.update(arms(0.8, 0.6), W, H, 0);
    expect(r.reps).toBe(3);
    expect(r.completed).toBe(true);
  });

  it("overhead_reach yêu cầu khuỷu tay duỗi", () => {
    const t = new ExerciseTracker("overhead_reach");
    const bent = makeLms({
      11: [0.4, 0.4], 12: [0.6, 0.4],
      13: [0.2, 0.15], 14: [0.8, 0.15],
      15: [0.4, 0.05], 16: [0.6, 0.05],
    });
    const r = t.update(bent, W, H, 0);
    expect(r.event).toBeNull();
    expect(r.feedback).toContain("khuỷu");
  });

  it("shoulder_stretch đếm và từ chối giơ quá cao", () => {
    const t = new ExerciseTracker("shoulder_stretch");
    t.update(arms(0.8, 0.6), W, H, 0);
    const tooHigh = t.update(arms(0.05, 0.22), W, H, 0);
    expect(tooHigh.event).toBeNull();
    expect(tooHigh.feedback).toContain("ngang vai");
    expect(t.update(armsSide(0.25), W, H, 0).event).toBe("peak");
    t.update(arms(0.8, 0.6), W, H, 0);
    expect(t.reps).toBe(1);
  });

  it("không thấy người thì không đếm", () => {
    const t = new ExerciseTracker("squat");
    const r = t.update(null, W, H, 0);
    expect(r.tracking).toBe(false);
    expect(t.reps).toBe(0);
  });

  const squatFull = (bent: boolean) => {
    const knee: [number, number] = bent ? [0.62, 0.75] : [0.45, 0.75];
    return makeLms({
      11: [0.4, 0.3], 12: [0.6, 0.3],
      23: [0.45, 0.6], 24: [0.55, 0.6],
      25: knee, 26: [knee[0] + 0.1, knee[1]],
      27: [0.45, 0.9], 28: [0.55, 0.9],
    });
  };

  it("squat bằng góc gối khi thấy gối", () => {
    const t = new ExerciseTracker("squat", 10, 1000);
    expect(t.update(squatFull(false), W, H, 0).calibrating).toBe(true);
    expect(t.update(squatFull(false), W, H, 1100).mode).toBe("knee");
    expect(t.update(squatFull(true), W, H, 1200).event).toBe("peak");
    expect(t.update(squatFull(false), W, H, 1300).event).toBe("rep");
    expect(t.reps).toBe(1);
  });

  const shouldersOnly = (y: number) => makeLms({ 11: [0.4, y], 12: [0.6, y] });

  it("squat dự phòng bằng độ hạ vai (webcam laptop)", () => {
    const t = new ExerciseTracker("squat", 10, 1000);
    for (let i = 0; i < 12; i++) t.update(shouldersOnly(0.3), W, H, i * 100);
    const r = t.update(shouldersOnly(0.3), W, H, 1300);
    expect(r.mode).toBe("shoulder_drop");
    expect(r.event).toBeNull();
    expect(t.update(shouldersOnly(0.42), W, H, 1400).event).toBe("peak");
    expect(t.update(shouldersOnly(0.3), W, H, 1500).event).toBe("rep");
    expect(t.reps).toBe(1);
  });
});
