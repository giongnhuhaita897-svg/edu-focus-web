// @vitest-environment jsdom
import React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PostWorkoutStretchPanel } from "./PostWorkoutStretchPanel";
import { getRoutineTotalSeconds, getStretchRoutine } from "./post-workout-stretches";

vi.mock("./face-canvas-renderer", () => ({ playGentleAlertTone: vi.fn() }));

/** Chạy từng giây một để React kịp xử lý hiệu ứng chuyển bước giữa các giây */
function tick(seconds: number) {
  for (let i = 0; i < seconds; i++) {
    act(() => {
      vi.advanceTimersByTime(1000);
    });
  }
}

describe("PostWorkoutStretchPanel", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("hiện động tác đầu tiên và nút bắt đầu, chưa chạy đồng hồ", () => {
    render(<PostWorkoutStretchPanel exercise="squat" exerciseName="Squat" onClose={() => {}} />);
    const routine = getStretchRoutine("squat");
    expect(screen.getByText("Động tác 1 / " + routine.steps.length)).toBeTruthy();
    expect(screen.getAllByText(routine.steps[0].name).length).toBeGreaterThan(0);
    expect(screen.getByText("Bắt đầu giãn cơ")).toBeTruthy();
    tick(5);
    expect(screen.getByText("Động tác 1 / " + routine.steps.length)).toBeTruthy(); // chưa bấm → không chạy
  });

  it("tự báo đổi bên rồi chuyển sang động tác kế tiếp khi hết giờ", () => {
    render(<PostWorkoutStretchPanel exercise="squat" exerciseName="Squat" onClose={() => {}} />);
    const routine = getStretchRoutine("squat");
    fireEvent.click(screen.getByText("Bắt đầu giãn cơ"));
    tick(1);
    expect(screen.getByText("Bên phải")).toBeTruthy();
    tick(routine.steps[0].seconds); // qua nửa bước
    expect(screen.getByText("Đổi sang bên trái")).toBeTruthy();
    tick(routine.steps[0].seconds); // hết bước 1
    expect(screen.getByText("Động tác 2 / " + routine.steps.length)).toBeTruthy();
  });

  it("chạy hết bộ giãn cơ thì báo hoàn thành", () => {
    render(<PostWorkoutStretchPanel exercise="overhead_reach" exerciseName="Overhead" onClose={() => {}} />);
    const total = getRoutineTotalSeconds(getStretchRoutine("overhead_reach"));
    fireEvent.click(screen.getByText("Bắt đầu giãn cơ"));
    tick(total + 2);
    expect(screen.getByText("Hoàn thành giãn cơ!")).toBeTruthy();
    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("100");
  });

  it("tạm dừng thì đồng hồ đứng, bỏ qua động tác thì sang bước sau", () => {
    render(<PostWorkoutStretchPanel exercise="shoulder_stretch" exerciseName="Stretch" onClose={() => {}} />);
    const routine = getStretchRoutine("shoulder_stretch");
    fireEvent.click(screen.getByText("Bắt đầu giãn cơ"));
    tick(3);
    fireEvent.click(screen.getByText("Tạm dừng"));
    const before = screen.getByRole("progressbar").getAttribute("aria-valuenow");
    tick(10);
    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe(before);
    fireEvent.click(screen.getByText("Bỏ qua động tác"));
    expect(screen.getByText("Động tác 2 / " + routine.steps.length)).toBeTruthy();
  });

  it("nút Bỏ qua gọi onClose", () => {
    const onClose = vi.fn();
    render(<PostWorkoutStretchPanel exercise="squat" exerciseName="Squat" onClose={onClose} />);
    fireEvent.click(screen.getByLabelText("Bỏ qua phần giãn cơ"));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
