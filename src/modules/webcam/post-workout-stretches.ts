import type { ExerciseType } from "@/types/database";

/**
 * Các động tác giãn cơ cơ bản sau mỗi lần tập (Tab 2: Giám sát Tập thể dục & Đếm nhịp).
 * Nhóm có thể sửa nội dung / thời gian trực tiếp tại đây mà không cần sửa giao diện.
 */
export interface StretchStep {
  id: string;
  name: string;
  instruction: string;
  /** Số giây giữ cho MỖI bên (hoặc cả động tác nếu không chia hai bên) */
  seconds: number;
  /** true: làm lần lượt hai bên → tổng thời gian = seconds × 2 */
  bothSides: boolean;
}

export interface StretchRoutine {
  title: string;
  /** Nhóm cơ được giãn, hiển thị dưới tiêu đề */
  focus: string;
  steps: StretchStep[];
}

export const STRETCH_SAFETY_NOTE =
  "Giãn nhẹ nhàng, chỉ đến mức hơi căng, không đau. Nếu thấy đau nhói hoặc chóng mặt hãy dừng lại và nghỉ ngơi.";

export const POST_WORKOUT_STRETCHES: Record<ExerciseType, StretchRoutine> = {
  overhead_reach: {
    title: "Giãn cơ sau bài Giơ hai tay qua đầu",
    focus: "Vai, cánh tay và hai bên sườn",
    steps: [
      {
        id: "triceps",
        name: "Giãn cơ tay sau (tam đầu)",
        instruction:
          "Đưa một tay lên cao, gập khuỷu để bàn tay chạm vào lưng. Tay kia nhẹ nhàng kéo khuỷu về phía sau đầu. Giữ lưng thẳng, không ưỡn thắt lưng.",
        seconds: 20,
        bothSides: true,
      },
      {
        id: "cross-body",
        name: "Giãn vai ngang ngực",
        instruction:
          "Duỗi một tay ngang trước ngực, tay kia ôm lấy cẳng tay kéo vào gần ngực. Vai thả lỏng, không nhún lên.",
        seconds: 20,
        bothSides: true,
      },
      {
        id: "side-bend",
        name: "Nghiêng người giãn sườn",
        instruction:
          "Một tay giơ cao qua đầu, nghiêng người sang bên đối diện cho đến khi thấy sườn được kéo giãn. Hông giữ yên, thở đều.",
        seconds: 15,
        bothSides: true,
      },
      {
        id: "shoulder-rolls",
        name: "Xoay vai thả lỏng",
        instruction:
          "Nhấc hai vai lên gần tai, xoay ra sau rồi hạ xuống thật chậm. Lặp lại nhịp nhàng và hít thở đều.",
        seconds: 20,
        bothSides: false,
      },
    ],
  },
  shoulder_stretch: {
    title: "Giãn cơ sau bài Dang tay mở ngực",
    focus: "Ngực, vai, cổ và cổ tay",
    steps: [
      {
        id: "chest-open",
        name: "Mở ngực, đan tay sau lưng",
        instruction:
          "Đan hai bàn tay sau lưng, duỗi thẳng tay, mở ngực và kéo hai bả vai nhẹ về phía sau. Không ưỡn thắt lưng.",
        seconds: 20,
        bothSides: false,
      },
      {
        id: "cross-body",
        name: "Giãn vai ngang ngực",
        instruction:
          "Duỗi một tay ngang trước ngực, tay kia ôm lấy cẳng tay kéo vào gần ngực. Vai thả lỏng, không nhún lên.",
        seconds: 20,
        bothSides: true,
      },
      {
        id: "neck-tilt",
        name: "Nghiêng cổ sang bên",
        instruction:
          "Ngồi hoặc đứng thẳng, nghiêng đầu để tai tiến gần vai cùng bên, vai còn lại thả lỏng. Có thể đặt nhẹ tay lên đầu, không kéo mạnh.",
        seconds: 20,
        bothSides: true,
      },
      {
        id: "wrist",
        name: "Giãn cổ tay và cẳng tay",
        instruction:
          "Duỗi một tay ra trước, lòng bàn tay hướng lên, tay kia nhẹ nhàng kéo các ngón tay xuống. Tốt cho người ngồi gõ phím nhiều.",
        seconds: 15,
        bothSides: true,
      },
    ],
  },
  squat: {
    title: "Giãn cơ sau bài Squat",
    focus: "Đùi, bắp chân, hông và mông",
    steps: [
      {
        id: "quad",
        name: "Giãn cơ đùi trước",
        instruction:
          "Đứng thẳng, một tay vịn bàn hoặc tường. Gập một gối, nắm cổ chân kéo gót về phía mông. Hai đầu gối khép sát nhau.",
        seconds: 20,
        bothSides: true,
      },
      {
        id: "hamstring",
        name: "Giãn cơ đùi sau",
        instruction:
          "Ngồi ở mép ghế, duỗi thẳng một chân với gót chạm sàn. Giữ lưng thẳng và nghiêng người nhẹ về phía trước từ hông.",
        seconds: 20,
        bothSides: true,
      },
      {
        id: "calf",
        name: "Giãn cơ bắp chân",
        instruction:
          "Hai tay chống tường, một chân bước ra sau, gót chân sau áp sát sàn rồi đẩy nhẹ hông về phía tường.",
        seconds: 20,
        bothSides: true,
      },
      {
        id: "hip-glute",
        name: "Giãn hông và mông",
        instruction:
          "Ngồi trên ghế, gác mắt cá chân lên đùi bên kia (hình số 4). Giữ lưng thẳng, nghiêng nhẹ người về phía trước.",
        seconds: 20,
        bothSides: true,
      },
      {
        id: "breathing",
        name: "Hít thở sâu thả lỏng",
        instruction:
          "Đứng thẳng, hít vào bằng mũi khoảng 4 giây, thở ra bằng miệng khoảng 6 giây. Lặp lại vài lần cho nhịp tim chậm lại.",
        seconds: 20,
        bothSides: false,
      },
    ],
  },
};

export function getStretchRoutine(exercise: ExerciseType): StretchRoutine {
  return POST_WORKOUT_STRETCHES[exercise];
}

export function getStepTotalSeconds(step: StretchStep): number {
  return step.bothSides ? step.seconds * 2 : step.seconds;
}

export function getRoutineTotalSeconds(routine: StretchRoutine): number {
  return routine.steps.reduce((sum, s) => sum + getStepTotalSeconds(s), 0);
}

/** 125 → "2:05" */
export function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}
