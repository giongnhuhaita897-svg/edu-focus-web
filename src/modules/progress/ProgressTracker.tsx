"use client";

import { useEffect, useState } from "react";
import styles from "./progress.module.css";
import { STAGES, type Stage } from "./progressLogic";
import { useProgress } from "./useProgress";

const cx = (...c: Array<string | false | undefined>) => c.filter(Boolean).join(" ");

/* ---------- Hình cây: mỗi dạng tiến hóa là một bản vẽ SVG ---------- */

const STEM_H = [0, 38, 66, 96, 118];
// [vị trí dọc thân 0..1, bên trái(-1)/phải(1), độ dài lá]
const LEAVES: Array<Array<[number, 1 | -1, number]>> = [
  [],
  [[0.85, -1, 22], [0.85, 1, 22]],
  [[0.45, -1, 28], [0.45, 1, 28], [0.9, -1, 24], [0.9, 1, 24]],
  [[0.3, -1, 34], [0.3, 1, 34], [0.6, -1, 30], [0.6, 1, 30], [0.92, -1, 26], [0.92, 1, 26]],
  [[0.3, -1, 34], [0.3, 1, 34], [0.6, -1, 30], [0.6, 1, 30]],
];

function Flower({ x, y, r }: { x: number; y: number; r: number }) {
  return (
    <g>
      {[0, 60, 120, 180, 240, 300].map((a) => (
        <circle
          key={a}
          cx={x + Math.cos((a * Math.PI) / 180) * r}
          cy={y + Math.sin((a * Math.PI) / 180) * r}
          r={r * 0.72}
          fill="var(--pt-bloom)"
        />
      ))}
      <circle cx={x} cy={y} r={r * 0.6} fill="var(--pt-sun)" />
    </g>
  );
}

function PlantArt({ stage, evolving }: { stage: number; evolving: boolean }) {
  const h = STEM_H[stage] ?? 0;
  return (
    <svg
      viewBox="0 0 200 230"
      className={cx(styles.art, evolving && styles.artEvolve)}
      role="img"
      aria-label={`Hình cây ở dạng ${STAGES[stage].name}`}
    >
      <ellipse cx="100" cy="208" rx="80" ry="14" fill="var(--pt-soil)" />
      <ellipse cx="100" cy="203" rx="62" ry="9" fill="var(--pt-soil-top)" />

      {stage === 0 && (
        <g transform="rotate(-12 100 196)">
          <ellipse cx="100" cy="196" rx="12" ry="8" fill="var(--pt-seed)" />
          <path d="M92 195 Q100 190 108 195" stroke="var(--pt-soil)" strokeWidth="2" fill="none" />
        </g>
      )}

      {stage >= 1 && stage <= 4 && (
        <g>
          <path
            d={`M100 202 Q95 ${202 - h / 2} 100 ${202 - h}`}
            stroke="var(--pt-leaf-dark)"
            strokeWidth={stage < 3 ? 4 : 5}
            strokeLinecap="round"
            fill="none"
          />
          {LEAVES[stage].map(([f, side, size], i) => (
            <ellipse
              key={i}
              cx={size / 2}
              cy={0}
              rx={size / 2}
              ry={size * 0.28}
              fill={i % 2 ? "var(--pt-leaf)" : "var(--pt-leaf-light)"}
              transform={`translate(100 ${202 - h * f}) rotate(${side === 1 ? -35 : -145})`}
            />
          ))}
          {stage === 4 && (
            <g>
              <path d="M100 150 Q78 140 70 120" stroke="var(--pt-leaf-dark)" strokeWidth="3" fill="none" strokeLinecap="round" />
              <path d="M100 138 Q124 128 132 108" stroke="var(--pt-leaf-dark)" strokeWidth="3" fill="none" strokeLinecap="round" />
              <Flower x={70} y={118} r={6} />
              <Flower x={132} y={106} r={6} />
              <Flower x={100} y={202 - h} r={11} />
            </g>
          )}
          {stage === 3 && <circle cx="100" cy={202 - h} r="5" fill="var(--pt-leaf-light)" />}
        </g>
      )}

      {stage === 5 && (
        <g>
          <path d="M89 205 C95 172 95 140 92 112 L108 112 C105 140 105 172 111 205 Z" fill="var(--pt-trunk)" />
          <path d="M100 150 L74 124 M100 138 L128 116" stroke="var(--pt-trunk)" strokeWidth="6" strokeLinecap="round" />
          <circle cx="66" cy="108" r="30" fill="var(--pt-leaf)" />
          <circle cx="136" cy="106" r="32" fill="var(--pt-leaf)" />
          <circle cx="100" cy="88" r="42" fill="var(--pt-leaf-dark)" />
          <circle cx="100" cy="58" r="28" fill="var(--pt-leaf-light)" />
          {[[78, 70], [118, 76], [100, 100], [52, 112], [146, 112], [100, 46]].map(([x, y]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r="5" fill="var(--pt-bloom)" />
          ))}
        </g>
      )}
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="10" />
      <path d="m8 12 3 3 5-6" />
    </svg>
  );
}

/* ---------- Màn hình chính ---------- */

export default function ProgressTracker() {
  const p = useProgress();
  const [evolvedTo, setEvolvedTo] = useState<Stage | null>(null);

  useEffect(() => {
    if (!evolvedTo) return;
    const id = window.setTimeout(() => setEvolvedTo(null), 6000);
    return () => window.clearTimeout(id);
  }, [evolvedTo]);

  const handleComplete = () => {
    const evolved = p.complete();
    if (evolved) setEvolvedTo(evolved);
  };
  const handleUndo = () => {
    setEvolvedTo(null);
    p.undo();
  };

  const span = p.next ? p.next.minDays - p.stage.minDays : 1;
  const pct = p.next ? Math.min(100, Math.max(0, Math.round(((p.streak - p.stage.minDays) / span) * 100))) : 100;

  return (
    <section className={styles.root} aria-labelledby="pt-title">
      <p className={styles.badge}>Theo dõi tiến trình • Chuỗi luyện tập mỗi ngày</p>
      <h1 id="pt-title" className={styles.title}>Theo dõi Tiến trình Luyện tập</h1>
      <p className={styles.lead}>
        Hoàn thành luyện tập mỗi ngày để giữ chuỗi. Chuỗi càng dài, cây của bạn càng tiến hóa.
      </p>

      <div className={styles.grid}>
        {/* Cột trái: cây + hành động */}
        <div className={styles.card}>
          <div className={styles.cardHead}>
            <h2 className={styles.cardTitle}>Cây Tiến hóa theo Chuỗi ngày</h2>
            <span className={styles.chip}>Dạng: {p.stage.name}</span>
          </div>

          <div className={styles.stage}>
            <div className={styles.pills}>
              <span className={styles.pill}>Chuỗi: {p.streak} ngày</span>
              <span className={styles.pill}>
                {p.next ? `Mốc kế: ${p.next.name} (${p.next.minDays} ngày)` : "Đã đạt dạng cuối"}
              </span>
            </div>

            <PlantArt stage={p.stageIndex} evolving={evolvedTo !== null} />

            <h3 className={styles.stageName}>{p.stage.name}</h3>
            <p className={styles.stageHint}>{p.stage.hint}</p>

            {evolvedTo && (
              <p className={styles.evolve} role="status">
                Tiến hóa! Cây của bạn đã thành {evolvedTo.name}.
              </p>
            )}

            <div className={styles.next}>
              <p>
                {p.next ? (
                  <>Còn {Math.max(0, p.next.minDays - p.streak)} ngày để tiến hóa thành {p.next.name}</>
                ) : (
                  <>Giữ chuỗi để duy trì dạng cuối cùng</>
                )}
              </p>
              <div className={styles.bar} role="progressbar" aria-label="Tiến độ tới mốc kế tiếp" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
                <span style={{ width: `${pct}%` }} />
              </div>
            </div>

            <dl className={styles.tiles}>
              <div>
                <dt>Chuỗi hiện tại</dt>
                <dd className={styles.accent}>{p.streak} ngày</dd>
              </div>
              <div>
                <dt>Kỷ lục</dt>
                <dd>{p.best} ngày</dd>
              </div>
              <div>
                <dt>Tổng số ngày</dt>
                <dd>{p.total} ngày</dd>
              </div>
            </dl>
          </div>

          <div className={styles.actions}>
            <button className={styles.btnGhost} onClick={handleUndo} disabled={!p.doneToday}>
              Hoàn tác hôm nay
            </button>
            {p.doneToday ? (
              <button className={cx(styles.btn, styles.btnDone)} disabled>
                <CheckIcon /> Đã hoàn thành hôm nay
              </button>
            ) : (
              <button className={styles.btn} onClick={handleComplete}>
                <CheckIcon /> Hoàn thành luyện tập hôm nay
              </button>
            )}
          </div>
        </div>

        {/* Cột phải: 7 ngày + các mốc */}
        <aside className={styles.card}>
          <h2 className={styles.cardTitle}>Các mốc tiến hóa của cây</h2>
          <p className={styles.sub}>Giữ chuỗi luyện tập mỗi ngày để cây chuyển sang dạng mới.</p>

          {p.broken && !p.doneToday && (
            <p className={styles.warn}>
              Chuỗi đã đứt. Bắt đầu lại hôm nay, kỷ lục {p.best} ngày của bạn vẫn được giữ.
            </p>
          )}

          <ol className={styles.week} aria-label="7 ngày gần nhất">
            {p.week.map((d) => (
              <li key={d.key} className={cx(styles.day, d.isToday && styles.today)}>
                <span className={cx(styles.dot, d.done && styles.dotDone)} aria-hidden="true" />
                <span className={styles.dayLabel}>{d.label}</span>
                <span className={styles.sr}>{d.done ? ", đã hoàn thành" : ", chưa hoàn thành"}</span>
              </li>
            ))}
          </ol>

          <ol className={styles.stages}>
            {STAGES.map((s, i) => {
              const state = i === p.stageIndex ? "now" : p.best >= s.minDays ? "got" : "locked";
              return (
                <li
                  key={s.id}
                  className={cx(styles.st, state === "now" && styles.stNow, state === "locked" && styles.stLocked)}
                  aria-current={state === "now" ? "step" : undefined}
                >
                  <div className={styles.stTop}>
                    <span className={styles.stName}>{s.name}</span>
                    <span className={styles.stDays}>{s.minDays === 0 ? "Bắt đầu" : `${s.minDays} ngày`}</span>
                  </div>
                  <p className={styles.stHint}>{s.hint}</p>
                </li>
              );
            })}
          </ol>

          <p className={styles.tip}>
            <CheckIcon />
            <span>
              Chuỗi chỉ tăng khi bạn hoàn thành ít nhất một buổi mỗi ngày. Bỏ lỡ cả một ngày thì chuỗi về 0,
              còn kỷ lục vẫn được giữ.
            </span>
          </p>
        </aside>
      </div>
    </section>
  );
}
