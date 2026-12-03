import React, { useEffect, useMemo, useState } from "react";
import { Flame } from "lucide-react";
import { api } from "../api";
import { PageHeader, PageSkeleton } from "../components/ui/Feedback";
import type { HeatmapPayload } from "../types";
import { formatDisplayDate, formatDurationShort } from "../utils/time";

const INTENSITY_CLASSES: Record<0 | 1 | 2 | 3 | 4, string> = {
  0: "bg-[var(--bg-subtle)] border border-[var(--border-subtle)]",
  1: "bg-indigo-500/25 border border-indigo-500/30",
  2: "bg-indigo-500/50 border border-indigo-500/50",
  3: "bg-indigo-500/75 border border-indigo-500/75",
  4: "bg-indigo-600 border border-indigo-500",
};

export const HeatmapPage: React.FC = () => {
  const [year, setYear] = useState<number>(2026);
  const [data, setData] = useState<HeatmapPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeCell, setActiveCell] = useState<HeatmapPayload["days"][number] | null>(null);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const res = await api.getHeatmap(year);
        setData(res);
        setActiveCell(null);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [year]);

  // Organize days into columns (weeks) starting Sunday
  const weeks = useMemo(() => {
    if (!data || data.days.length === 0) return [];
    const firstDate = new Date(data.days[0].date + "T00:00:00Z");
    const padStart = firstDate.getUTCDay();
    const padded: Array<HeatmapPayload["days"][number] | null> = [
      ...Array(padStart).fill(null),
      ...data.days,
    ];
    const cols: Array<Array<HeatmapPayload["days"][number] | null>> = [];
    for (let i = 0; i < padded.length; i += 7) {
      const slice = padded.slice(i, i + 7);
      while (slice.length < 7) slice.push(null);
      cols.push(slice);
    }
    return cols;
  }, [data]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Yearly Consistency"
        icon={
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-indigo-500/20 bg-indigo-500/10 text-indigo-500">
            <Flame className="h-5 w-5" />
          </div>
        }
        title="Study Heatmap"
        description="Daily study intensity across the calendar year powered by your verified study ledger."
        actions={
          <div className="flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1 shadow-xs">
            {(data?.available_years || [2026, 2027]).map((y) => (
              <button
                key={y}
                type="button"
                onClick={() => setYear(y)}
                className={`btn-press rounded-lg px-3.5 py-1.5 text-xs font-medium transition ${
                  year === y
                    ? "bg-indigo-600 text-white shadow-xs"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                }`}
              >
                {y}
              </button>
            ))}
          </div>
        }
      />

      {loading || !data ? (
        <PageSkeleton cards={2} />
      ) : (
        <div className="tracker-card p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="text-[var(--text-secondary)]">
              <strong className="font-mono-tabular text-[var(--text-primary)]">
                {(data.total_seconds / 3600).toFixed(1)} hrs
              </strong>{" "}
              studied across{" "}
              <strong className="font-mono-tabular text-[var(--text-primary)]">
                {data.active_days}
              </strong>{" "}
              active {data.active_days === 1 ? "day" : "days"} in {data.year}.
            </div>

            <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
              <span>Less</span>
              {([0, 1, 2, 3, 4] as const).map((lvl) => (
                <span
                  key={lvl}
                  className={`inline-block h-3.5 w-3.5 rounded-[4px] ${INTENSITY_CLASSES[lvl]}`}
                  title={
                    lvl === 0
                      ? "0m"
                      : lvl === 1
                        ? "1–59m"
                        : lvl === 2
                          ? "1–3h"
                          : lvl === 3
                            ? "3–6h 45m"
                            : "6h 45m+"
                  }
                />
              ))}
              <span>More</span>
            </div>
          </div>

          <div className="overflow-x-auto pb-2">
            <div className="inline-flex gap-1">
              <div className="mr-1.5 grid grid-rows-7 gap-1 text-[10px] font-medium text-[var(--text-muted)]">
                <div className="h-3.5 leading-3.5">Sun</div>
                <div className="h-3.5 leading-3.5">Mon</div>
                <div className="h-3.5 leading-3.5">Tue</div>
                <div className="h-3.5 leading-3.5">Wed</div>
                <div className="h-3.5 leading-3.5">Thu</div>
                <div className="h-3.5 leading-3.5">Fri</div>
                <div className="h-3.5 leading-3.5">Sat</div>
              </div>

              {weeks.map((week, wIdx) => (
                <div key={wIdx} className="grid grid-rows-7 gap-1">
                  {week.map((cell, dIdx) =>
                    cell ? (
                      <button
                        key={cell.date}
                        type="button"
                        onMouseEnter={() => setActiveCell(cell)}
                        onClick={() => setActiveCell(cell)}
                        className={`h-3.5 w-3.5 rounded-[4px] transition hover:ring-2 hover:ring-indigo-400 ${
                          activeCell?.date === cell.date ? "ring-2 ring-indigo-500" : ""
                        } ${INTENSITY_CLASSES[cell.intensity]}`}
                        title={`${cell.date}: ${formatDurationShort(cell.total_seconds)}`}
                        aria-label={`${cell.date}: ${formatDurationShort(cell.total_seconds)}`}
                      />
                    ) : (
                      <div key={`empty-${wIdx}-${dIdx}`} className="h-3.5 w-3.5" />
                    )
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Selected / Hovered Day Inspector */}
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/55 p-4">
            {activeCell ? (
              <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-6">
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                    Date
                  </div>
                  <div className="mt-0.5 font-semibold text-[var(--text-primary)]">
                    {formatDisplayDate(activeCell.date)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                    Study Time
                  </div>
                  <div className="font-mono-tabular mt-0.5 font-semibold text-[var(--text-primary)]">
                    {formatDurationShort(activeCell.total_seconds)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                    Daily Target
                  </div>
                  <div className="font-mono-tabular mt-0.5 font-semibold text-[var(--text-primary)]">
                    {formatDurationShort(activeCell.target_minutes * 60)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                    Completion
                  </div>
                  <div className="font-mono-tabular mt-0.5 font-semibold text-indigo-500">
                    {activeCell.completion_percent}%
                  </div>
                </div>
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                    Coins Earned
                  </div>
                  <div className="font-mono-tabular mt-0.5 font-semibold text-amber-500">
                    +{activeCell.coins_earned}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                    Tasks Done
                  </div>
                  <div className="font-mono-tabular mt-0.5 font-semibold text-[var(--text-primary)]">
                    {activeCell.completed_tasks} / {activeCell.total_tasks}
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-xs text-[var(--text-muted)]">
                Hover or click any square above to inspect that day&apos;s study time, target completion, coins earned, and tasks.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
