import { describe, expect, it } from "vitest";
import type { ExerciseType } from "@/types/database";
import {
  POST_WORKOUT_STRETCHES,
  formatClock,
  getRoutineTotalSeconds,
  getStepTotalSeconds,
  getStretchRoutine,
} from "./post-workout-stretches";

const ALL_EXERCISES: ExerciseType[] = ["overhead_reach", "shoulder_stretch", "squat"];

describe("post-workout stretches", () => {
  it("mỗi bài tập đều có bộ giãn cơ riêng, đủ bước, thời gian hợp lý", () => {
    for (const ex of ALL_EXERCISES) {
      const routine = getStretchRoutine(ex);
      expect(routine.steps.length).toBeGreaterThanOrEqual(3);
      const total = getRoutineTotalSeconds(routine);
      expect(total).toBeGreaterThanOrEqual(90); // ≥ 1,5 phút
      expect(total).toBeLessThanOrEqual(240); // ≤ 4 phút (vừa trong pha nghỉ 5 phút)
      const ids = routine.steps.map((s) => s.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const s of routine.steps) {
        expect(s.seconds).toBeGreaterThan(0);
        expect(s.name.length).toBeGreaterThan(0);
        expect(s.instruction.length).toBeGreaterThan(20);
      }
    }
  });

  it("không bỏ sót bài tập nào trong bảng dữ liệu", () => {
    expect(Object.keys(POST_WORKOUT_STRETCHES).sort()).toEqual([...ALL_EXERCISES].sort());
  });

  it("tính thời gian hai bên và định dạng đồng hồ", () => {
    expect(getStepTotalSeconds({ id: "a", name: "a", instruction: "x", seconds: 20, bothSides: true })).toBe(40);
    expect(getStepTotalSeconds({ id: "b", name: "b", instruction: "x", seconds: 20, bothSides: false })).toBe(20);
    expect(formatClock(125)).toBe("2:05");
    expect(formatClock(0)).toBe("0:00");
    expect(formatClock(-3)).toBe("0:00");
  });
});
