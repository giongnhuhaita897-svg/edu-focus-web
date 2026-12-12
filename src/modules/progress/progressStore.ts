/**
 * Kho dữ liệu nhỏ dùng chung: bất kỳ component nào (Pomodoro, Phòng Kỷ luật...)
 * cũng có thể gọi completeToday() và trang Theo dõi tiến trình tự cập nhật.
 * Dữ liệu lưu trong localStorage của trình duyệt.
 */
import {
  STAGES,
  currentStreak,
  sanitize,
  stageIndexFor,
  toKey,
  type DateKey,
  type Stage,
} from "./progressLogic";

const STORAGE_KEY = "edu-focus:progress:v1";
const EMPTY: readonly DateKey[] = [];

let cache: readonly DateKey[] | null = null; // null = chưa đọc từ localStorage
const listeners = new Set<() => void>();

function read(): readonly DateKey[] {
  if (cache === null) {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      cache = raw ? sanitize(JSON.parse(raw)) : EMPTY;
    } catch {
      cache = EMPTY;
    }
  }
  return cache;
}

function write(next: readonly DateKey[]) {
  cache = next;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    /* bị chặn hoặc đầy bộ nhớ: dữ liệu vẫn còn trong phiên này */
  }
  listeners.forEach((l) => l());
}

/* ----- dùng cho useSyncExternalStore ----- */
export function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) {
      cache = null; // tab khác vừa ghi: đọc lại
      cb();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}
export const getSnapshot = (): readonly DateKey[] => read();
/** Trên server luôn rỗng để tránh lệch hydration của Next.js */
export const getServerSnapshot = (): readonly DateKey[] => EMPTY;

/* ----- hành động ----- */

/** Đánh dấu hôm nay đã luyện tập. Trả về dạng mới nếu cây vừa tiến hóa. */
export function completeToday(): Stage | null {
  const today = toKey();
  const cur = read();
  if (cur.includes(today)) return null;
  const before = stageIndexFor(currentStreak(new Set(cur), today));
  const next = [...cur, today].sort();
  write(next);
  const after = stageIndexFor(currentStreak(new Set(next), today));
  return after > before ? STAGES[after] : null;
}

export function undoToday(): void {
  const today = toKey();
  const cur = read();
  if (cur.includes(today)) write(cur.filter((k) => k !== today));
}
