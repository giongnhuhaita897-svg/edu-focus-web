/**
 * Cấu hình ngưỡng nhận diện cho Tab 1: Giám sát Ngồi học & Tập trung
 * (MediaPipe FaceLandmarker + ObjectDetector Điện thoại/iPad + HandLandmarker Lướt tay).
 * Nhóm có thể tinh chỉnh trực tiếp các thông số tại đây mà không cần sửa giao diện.
 */

export interface StudyFocusThresholds {
  /** Ngưỡng điểm nhắm mắt (0..1) từ MediaPipe blendshapes (eyeBlinkLeft / eyeBlinkRight) */
  eyeBlinkScoreThreshold: number;
  /** Ngưỡng dự phòng tỷ lệ mở mắt EAR (Eye Aspect Ratio) nếu không có blendshapes */
  eyeAspectRatioThreshold: number;
  /** Ngưỡng điểm ánh mắt nhìn xuống (eyeLookDownLeft / eyeLookDownRight) */
  eyeLookDownThreshold: number;
  /** Thời gian nhắm mắt hoặc gục đầu liên tục (ms) trước khi báo buồn ngủ */
  drowsyDurationMs: number;
  /** Khoảng nhắc lại (ms) trong cùng 1 đợt buồn ngủ kéo dài (mỗi đợt chỉ đếm 1 lần) */
  drowsyCooldownMs: number;
  /** Góc cúi đầu xuống (độ, pitch dương) để nhận diện tư thế gục đầu */
  headPitchDownThresholdDeg: number;
  /** Góc cúi đầu nhẹ (độ) khi xem điện thoại dưới bàn hoặc viết vở */
  headPitchLookDownThresholdDeg: number;
  /** Góc quay mặt trái/phải (độ, |yaw|) để coi là quay đi mất tập trung */
  headYawDistractionDeg: number;
  /** Góc ngẩng/cúi đầu quá lớn (độ, |pitch|) để coi là không nhìn vào bài học */
  headPitchDistractionDeg: number;
  /** Thời gian quay mặt đi liên tục (ms) trước khi tính là 1 lần xao nhãng */
  distractionDurationMs: number;
  /** Thời gian nhìn cúi xuống lâu (khi không bật chế độ ghi chép vở) trước khi nhắc */
  lookDownDistractionDurationMs: number;
  /** Thời gian không thấy khuôn mặt (ms) trước khi báo vắng mặt & tính 1 lần xao nhãng */
  absenceDurationMs: number;
  /** Khoảng nhắc lại (ms) trong cùng 1 đợt xao nhãng kéo dài (mỗi đợt chỉ đếm 1 lần) */
  distractionCooldownMs: number;

  // --- Nhận diện Điện thoại / iPad (ObjectDetector) ---
  /** Chu kỳ quét vật thể (ms) — 450ms ~ 2.2 FPS để nhẹ CPU laptop */
  objectDetectionIntervalMs: number;
  /** Ngưỡng độ tin cậy tối thiểu cho vật thể "cell phone" (điện thoại) */
  phoneConfidenceThreshold: number;
  /** Ngưỡng độ tin cậy cho "tv" / "laptop" cầm trước mặt (thường là iPad/tablet) */
  tabletScreenConfidenceThreshold: number;
  /** Diện tích tối thiểu (% khung hình) để tránh nhận nhầm TV xa trên tường */
  minTabletBoxAreaRatio: number;
  /** Thời gian cầm/để lộ điện thoại hoặc iPad liên tục (ms) trước khi tính xao nhãng */
  deviceDistractionDurationMs: number;

  // --- Nhận diện Cử động tay lướt điện thoại / iPad (HandLandmarker) ---
  /** Chu kỳ quét bàn tay (ms) — 160ms ~ 6 FPS để bắt kịp nhịp vuốt ngón cái/ngón trỏ */
  handDetectionIntervalMs: number;
  /** Cửa sổ thời gian (ms) phân tích chuỗi động tác lướt lặp lại */
  scrollWindowMs: number;
  /** Biên độ tối thiểu mỗi nhịp vuốt của ngón tay so với cổ tay (tọa độ chuẩn hóa 0..1) */
  scrollMinStepDelta: number;
  /** Số nhịp vuốt lặp lại tối thiểu trong cửa sổ để phân biệt lướt feed với lật 1 trang sách */
  scrollMinFlickCount: number;
  /** Thời gian lướt tay liên tục (ms) trước khi báo xao nhãng */
  scrollingDurationMs: number;

  // --- Quy tắc Phạt Kỷ luật (Tự động kết thúc phiên & phạt về 0 phút) ---
  /**
   * Số đợt xao nhãng tối đa cho phép; vượt quá (> 10, tức từ 11 đợt) sẽ kết thúc phiên & phạt 0 phút.
   * (Đã bỏ quy tắc phạt khi độ tập trung < 75%; % tập trung giờ chỉ để tham khảo.)
   */
  maxDistractionsBeforePenalty: number;

  // --- Vòng lặp & Âm thanh ---
  /** Chu kỳ phân tích khuôn mặt (ms) — 120ms ~ 8 FPS */
  detectionIntervalMs: number;
  /** Giới hạn bước thời gian tối đa mỗi lần cập nhật (ms) để tránh lệch khi chuyển tab */
  maxFrameDeltaMs: number;
  /** Đường dẫn tệp âm thanh cảnh báo típ-típ-típ trong public/sounds/ */
  alertBeepAudioPath: string;
  /** Tần số và độ dài âm thanh nhắc nhở dự phòng (Web Audio API) */
  alertAudioFrequencyHz: number;
  alertAudioDurationMs: number;
}

export const STUDY_FOCUS_THRESHOLDS: StudyFocusThresholds = {
  // Các ngưỡng góc/điểm mắt bên dưới được so với TƯ THẾ GỐC đã hiệu chỉnh của từng bạn
  // (xem observer-thresholds.ts), nên có thể đặt nhạy hơn mà không bắt nhầm.
  eyeBlinkScoreThreshold: 0.45,
  eyeAspectRatioThreshold: 0.21,
  eyeLookDownThreshold: 0.45,
  drowsyDurationMs: 1500,
  /** Trong 1 đợt buồn ngủ kéo dài: nhắc lại mỗi 6 giây (không cộng thêm lần đếm) */
  drowsyCooldownMs: 6000,
  headPitchDownThresholdDeg: 20,
  headPitchLookDownThresholdDeg: 8,
  headYawDistractionDeg: 25,
  headPitchDistractionDeg: 26,
  distractionDurationMs: 2200,
  lookDownDistractionDurationMs: 3000,
  absenceDurationMs: 3000,
  /** Trong 1 đợt xao nhãng kéo dài: nhắc lại mỗi 8 giây (không cộng thêm lần đếm) */
  distractionCooldownMs: 8000,

  objectDetectionIntervalMs: 300,
  phoneConfidenceThreshold: 0.3,
  tabletScreenConfidenceThreshold: 0.45,
  minTabletBoxAreaRatio: 0.03,
  deviceDistractionDurationMs: 1900,

  handDetectionIntervalMs: 120,
  scrollWindowMs: 3000,
  scrollMinStepDelta: 0.018,
  scrollMinFlickCount: 3,
  scrollingDurationMs: 2000,

  maxDistractionsBeforePenalty: 10,

  detectionIntervalMs: 120,
  maxFrameDeltaMs: 1000,
  alertBeepAudioPath: "/sounds/tip-tip-tip.mp3",
  alertAudioFrequencyHz: 2400,
  alertAudioDurationMs: 95,
};

export const FACE_LANDMARKER_ASSETS = {
  /** Đường dẫn mô hình khuôn mặt nội bộ trong public/models/ */
  localModelPath: "/models/face_landmarker.task",
  /** Đường dẫn mô hình khuôn mặt CDN dự phòng */
  cdnModelPath:
    "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
  /** Đường dẫn bộ WASM nội bộ trong public/mediapipe/wasm */
  localWasmRoot: "/mediapipe/wasm",
  /** Đường dẫn bộ WASM CDN dự phòng */
  cdnWasmRoot:
    "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm",
} as const;

export const OBJECT_DETECTOR_ASSETS = {
  /** Mô hình EfficientDet-Lite0 nhận diện điện thoại & màn hình phụ/iPad */
  localModelPath: "/models/efficientdet_lite0.tflite",
  cdnModelPath:
    "https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/float16/1/efficientdet_lite0.tflite",
} as const;

export const HAND_LANDMARKER_ASSETS = {
  /** Mô hình HandLandmarker 21 điểm khớp bàn tay để nhận diện cử chỉ lướt */
  localModelPath: "/models/hand_landmarker.task",
  cdnModelPath:
    "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
} as const;

// ============================================================================
// Tab 2: Giám sát Tập thể dục & Đếm nhịp AI (MediaPipe PoseLandmarker Lite)
// ============================================================================

export const POSE_LANDMARKER_ASSETS = {
  /** Đường dẫn mô hình Pose nhẹ nhất nội bộ trong public/models/ */
  localModelPath: "/models/pose_landmarker_lite.task",
  /** Đường dẫn mô hình Pose CDN dự phòng (y hệt cách làm với FACE_LANDMARKER_ASSETS) */
  cdnModelPath:
    "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task",
} as const;

export interface ExercisePhaseThresholds {
  /** Phải đạt ngưỡng này mới tính là "đỉnh động tác" */
  peak: number;
  /** Phải hạ về dưới ngưỡng này mới tính là "vị trí nghỉ" (+1 nhịp) */
  rest: number;
  /** Chặn trên của vùng đỉnh (vd: dang tay ngang vai thì không giơ quá cao) */
  peakMax?: number;
}

/**
 * Cơ chế 2 ngưỡng Hysteresis cho 3 bài tập (nhóm có thể tinh chỉnh trực tiếp tại đây).
 * - overhead_reach / shoulder_stretch: góc nâng tay so với phương thẳng đứng hướng xuống
 *   (0° = buông thẳng, 90° = ngang vai, 180° = thẳng lên trời)
 * - squat: 180° - góc gối (đứng thẳng ≈ 0, squat sâu ≈ 90)
 * - squat_fallback: webcam laptop chỉ thấy từ thắt lưng lên → dùng độ hạ toạ độ Y của
 *   2 vai so với lúc đứng thẳng ban đầu, chia cho bề rộng vai
 */
export const EXERCISE_THRESHOLDS = {
  overhead_reach: { peak: 150, rest: 50 },
  shoulder_stretch: { peak: 75, rest: 30, peakMax: 125 },
  squat: { peak: 80, rest: 20 },
  squat_fallback: { peak: 0.35, rest: 0.12 },
} satisfies Record<string, ExercisePhaseThresholds>;

/** overhead_reach: khuỷu tay phải duỗi tương đối thẳng khi vươn cao qua đầu */
export const EXERCISE_ELBOW_STRAIGHT_MIN_DEG = 140;
/** Bỏ qua khớp có độ tin cậy (visibility) thấp hơn ngưỡng này */
export const EXERCISE_MIN_LANDMARK_VISIBILITY = 0.5;
/** Squat dự phòng: hiệu chỉnh vị trí vai đứng thẳng trong 1 giây đầu */
export const EXERCISE_SQUAT_CALIBRATION_MS = 1000;
