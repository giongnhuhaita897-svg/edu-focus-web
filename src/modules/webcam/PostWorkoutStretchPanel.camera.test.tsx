// @vitest-environment jsdom
import React, { type MutableRefObject } from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PostWorkoutStretchPanel } from "./PostWorkoutStretchPanel";
import type { PoseLandmark } from "./exercise-tracker";
import type { PoseFrame } from "./stretch-pose-checks";

vi.mock("./face-canvas-renderer", () => ({ playGentleAlertTone: vi.fn() }));

function frameOf(points: Record<number, [number, number]>): PoseFrame {
  const landmarks: PoseLandmark[] = Array.from({ length: 33 }, () => ({ x: 0, y: 0, visibility: 0 }));
  for (const [i, [x, y]] of Object.entries(points)) landmarks[Number(i)] = { x, y, visibility: 0.99 };
  return { landmarks, width: 640, height: 480 };
}
const SHOULDERS = { 11: [0.4, 0.4] as [number, number], 12: [0.6, 0.4] as [number, number] };
// Bước 1 của overhead_reach là "giãn cơ tay sau" (arm-overhead-bent)
const WRONG = frameOf({ ...SHOULDERS, 13: [0.4, 0.55], 15: [0.4, 0.7] }); // tay buông xuống
const RIGHT = frameOf({ ...SHOULDERS, 13: [0.38, 0.28], 15: [0.46, 0.22] }); // khuỷu cao + gập tay
const NOBODY: PoseFrame = { landmarks: null, width: 640, height: 480 };

type Listener = ((f: PoseFrame) => void) | null;

/** Mỗi giây: camera gửi 1 khung hình rồi đồng hồ chạy 1 giây */
function tickWith(ref: MutableRefObject<Listener>, frame: PoseFrame | null, seconds: number) {
  for (let i = 0; i < seconds; i++) {
    act(() => {
      if (frame) ref.current?.(frame);
      vi.advanceTimersByTime(1000);
    });
  }
}

describe("PostWorkoutStretchPanel + camera", () => {
  let ref: MutableRefObject<Listener>;
  beforeEach(() => {
    vi.useFakeTimers();
    ref = { current: null };
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  const setup = () => {
    render(<PostWorkoutStretchPanel exercise="overhead_reach" exerciseName="Overhead" onClose={() => {}} poseListenerRef={ref} />);
    fireEvent.click(screen.getByText("Bắt đầu giãn cơ"));
  };

  it("đăng ký nhận khung hình và gỡ đăng ký khi đóng", () => {
    const { unmount } = render(<PostWorkoutStretchPanel exercise="squat" exerciseName="S" onClose={() => {}} poseListenerRef={ref} />);
    expect(typeof ref.current).toBe("function");
    unmount();
    expect(ref.current).toBeNull();
  });

  it("sai tư thế → giờ đứng yên và hiện gợi ý; đúng tư thế → giờ chạy", () => {
    setup();
    tickWith(ref, WRONG, 5);
    expect(screen.getByText("0:20")).toBeTruthy(); // vẫn 20 giây, chưa trừ
    expect(screen.getByText(/Chỉnh tư thế:/)).toBeTruthy();
    tickWith(ref, RIGHT, 3);
    expect(screen.getByText("0:17")).toBeTruthy();
    expect(screen.getByText(/Đúng tư thế — đang tính giờ/)).toBeTruthy();
  });

  it("không thấy người → tạm dừng tính giờ", () => {
    setup();
    tickWith(ref, RIGHT, 2);
    tickWith(ref, NOBODY, 4);
    expect(screen.getByText("0:18")).toBeTruthy();
    expect(screen.getByText(/Không thấy bạn trong khung hình/)).toBeTruthy();
  });

  it("tắt ô kiểm tra camera → đồng hồ chạy bình thường dù tư thế chưa đúng", () => {
    setup();
    tickWith(ref, WRONG, 2); // để camera được coi là đang bật
    fireEvent.click(screen.getByLabelText("Dùng camera kiểm tra tư thế"));
    tickWith(ref, WRONG, 4);
    expect(screen.getByText("0:16")).toBeTruthy();
  });

  it("camera tắt (không có khung hình) → vẫn là đồng hồ bình thường", () => {
    setup();
    tickWith(ref, null, 3);
    expect(screen.getByText("0:17")).toBeTruthy();
    expect(screen.getByText(/Bật camera ở khung phía trên/)).toBeTruthy();
  });

  it("bài camera chưa kiểm tra được (xoay vai) vẫn tính giờ dù đang có camera", () => {
    setup();
    fireEvent.click(screen.getByText("Bỏ qua động tác")); // → cross-body
    fireEvent.click(screen.getByText("Bỏ qua động tác")); // → side-bend
    fireEvent.click(screen.getByText("Bỏ qua động tác")); // → shoulder-rolls (không có kiểm tra)
    expect(screen.getAllByText("Xoay vai thả lỏng").length).toBeGreaterThan(0);
    tickWith(ref, WRONG, 3);
    expect(screen.getByText("0:17")).toBeTruthy();
    expect(screen.getByText(/camera chưa kiểm tra được/)).toBeTruthy();
  });
});
