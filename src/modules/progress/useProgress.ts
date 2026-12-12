"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import {
  STAGES,
  bestStreak,
  currentStreak,
  lastDays,
  stageIndexFor,
  toKey,
  type DateKey,
  type Stage,
} from "./progressLogic";
import { completeToday, getServerSnapshot, getSnapshot, subscribe, undoToday } from "./progressStore";

const WEEKDAY = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];

export function useProgress() {
  const dates = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  // "Hôm nay" chỉ biết sau khi trang chạy trên trình duyệt (tránh lệch múi giờ khi SSR)
  const [today, setToday] = useState<DateKey | null>(null);
  useEffect(() => {
    setToday(toKey());
    const id = window.setInterval(() => setToday(toKey()), 60_000); // qua nửa đêm tự sang ngày mới
    return () => window.clearInterval(id);
  }, []);

  const done = useMemo(() => new Set(dates), [dates]);
  const streak = today ? currentStreak(done, today) : 0;
  const best = bestStreak(done);
  const stageIndex = stageIndexFor(streak);
  const stage: Stage = STAGES[stageIndex];
  const next: Stage | null = STAGES[stageIndex + 1] ?? null;

  const week = today
    ? lastDays(today, 7).map((key) => {
        const [y, m, d] = key.split("-").map(Number);
        return { key, label: WEEKDAY[new Date(y, m - 1, d).getDay()], done: done.has(key), isToday: key === today };
      })
    : [];

  return {
    ready: today !== null,
    streak,
    best,
    total: dates.length,
    stageIndex,
    stage,
    next,
    doneToday: today !== null && done.has(today),
    week,
    broken: today !== null && streak === 0 && dates.length > 0,
    complete: completeToday,
    undo: undoToday,
  };
}
