/**
 * Logic thuần (không phụ thuộc React) cho tính năng "Theo dõi tiến trình".
 * Muốn đổi mốc tiến hóa, chỉ cần sửa mảng STAGES bên dưới.
 */

/** Ngày theo giờ địa phương, dạng "YYYY-MM-DD" */
export type DateKey = string;

export interface Stage {
  id: string;
  name: string;
  /** Số ngày luyện tập liên tiếp tối thiểu để đạt dạng này */
  minDays: number;
  hint: string;
}

export const STAGES: readonly Stage[] = [
  { id: "seed", name: "Hạt giống", minDays: 0, hint: "Hoàn thành buổi luyện tập đầu tiên để hạt giống nảy mầm." },
  { id: "sprout", name: "Nảy mầm", minDays: 2, hint: "Mầm non đã nhú lên. Giữ đều mỗi ngày để cây lớn." },
  { id: "sapling", name: "Cây con", minDays: 5, hint: "Thân cây đã đứng vững, thêm vài chiếc lá mới." },
  { id: "young", name: "Cây xanh", minDays: 10, hint: "Cây xanh tốt hơn mỗi ngày bạn quay lại." },
  { id: "bloom", name: "Cây ra hoa", minDays: 21, hint: "Hoa đầu tiên nở. Thói quen đã bắt đầu thành hình." },
  { id: "ancient", name: "Cây cổ thụ", minDays: 45, hint: "Bạn đã giữ chuỗi đủ lâu để cây thành cổ thụ." },
];

const KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

export function toKey(d: Date = new Date()): DateKey {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function addDays(key: DateKey, n: number): DateKey {
  const [y, m, d] = key.split("-").map(Number);
  return toKey(new Date(y, m - 1, d + n));
}

/** n ngày gần nhất, cũ nhất ở đầu, hôm nay ở cuối */
export function lastDays(today: DateKey, n: number): DateKey[] {
  return Array.from({ length: n }, (_, i) => addDays(today, i - (n - 1)));
}

/**
 * Chuỗi hiện tại. Nếu hôm nay chưa hoàn thành thì chuỗi vẫn còn nguyên
 * (tính đến hôm qua) cho tới hết ngày hôm nay.
 */
export function currentStreak(done: ReadonlySet<DateKey>, today: DateKey): number {
  let cursor = done.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (done.has(cursor)) {
    n += 1;
    cursor = addDays(cursor, -1);
  }
  return n;
}

export function bestStreak(done: ReadonlySet<DateKey>): number {
  const sorted = [...done].sort();
  let best = 0;
  let run = 0;
  let prev: DateKey | null = null;
  for (const k of sorted) {
    run = prev !== null && addDays(prev, 1) === k ? run + 1 : 1;
    best = Math.max(best, run);
    prev = k;
  }
  return best;
}

export function stageIndexFor(streak: number): number {
  let idx = 0;
  STAGES.forEach((s, i) => {
    if (streak >= s.minDays) idx = i;
  });
  return idx;
}

/** Lọc dữ liệu đọc từ localStorage: chỉ giữ chuỗi ngày hợp lệ, bỏ trùng */
export function sanitize(raw: unknown): DateKey[] {
  if (!Array.isArray(raw)) return [];
  const ok = raw.filter((x): x is string => typeof x === "string" && KEY_RE.test(x));
  return [...new Set(ok)].sort();
}
