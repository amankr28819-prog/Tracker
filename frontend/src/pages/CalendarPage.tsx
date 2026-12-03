import React, { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Coins } from "lucide-react";
import { api } from "../api";
import type { AnalyticsPayload, DayPayload } from "../types";
import { formatDisplayDate, formatDurationShort } from "../utils/time";

const SUBJECT_LABELS: Record<string, string> = {
  dsa: "DSA",
  deep_learning: "Deep Learning",
  advanced_ml: "Advanced ML",
  sql: "SQL",
  english: "English",
  other: "Other",
};

export const CalendarPage: React.FC = () => {
  const [data, setData] = useState<AnalyticsPayload | null>(null);
  const [selectedDay, setSelectedDay] = useState<DayPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [monthCursor, setMonthCursor] = useState<{ year: number; month: number }>({
    year: 2026,
    month: 11,
  });

  useEffect(() => {
    const load = async () => {
      try {
        const res = await api.getAnalytics({ rangeType: "all" });
        setData(res);
        const [y, m] = res.today.date.split("-").map(Number);
        setMonthCursor({ year: y, month: m - 1 });
        const todayDetail = await api.getDay(res.today.date);
        setSelectedDay(todayDetail);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const calendarMap = useMemo(() => {
    const map: Record<string, AnalyticsPayload["calendar"][number]> = {};
    if (data) {
      for (const item of data.calendar) {
        map[item.date] = item;
      }
    }
    return map;
  }, [data]);

  const handleSelectDate = async (dateStr: string) => {
    if (!calendarMap[dateStr]) return;
    const detail = await api.getDay(dateStr);
    setSelectedDay(detail);
  };

  if (loading || !data) {
    return (
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center text-xs text-[var(--text-muted)]">
        Loading calendar...
      </div>
    );
  }

  const coinsByDate = data.coins.coins_by_date || {};
  const firstDayOfMonth = new Date(Date.UTC(monthCursor.year, monthCursor.month, 1));
  const startWeekday = firstDayOfMonth.getUTCDay();
  const daysInMonth = new Date(
    Date.UTC(monthCursor.year, monthCursor.month + 1, 0)
  ).getUTCDate();
  const monthLabel = new Intl.DateTimeFormat("en-IN", {
    timeZone: "UTC",
    month: "long",
    year: "numeric",
  }).format(firstDayOfMonth);

  const cells: Array<{ day: number | null; dateStr?: string }> = [];
  for (let i = 0; i < startWeekday; i++) cells.push({ day: null });
  for (let d = 1; d <= daysInMonth; d++) {
    const mStr = String(monthCursor.month + 1).padStart(2, "0");
    const dStr = String(d).padStart(2, "0");
    cells.push({ day: d, dateStr: `${monthCursor.year}-${mStr}-${dStr}` });
  }

  return (
    <div className="space-y-6">
      <div className="border-b border-[var(--border-subtle)] pb-4">
        <h1 className="text-xl font-semibold text-[var(--text-primary)]">Study Calendar</h1>
        <p className="mt-1 text-xs text-[var(--text-secondary)]">
          Monthly view of study hours, daily target status, coins earned, and backlog. Click a date to inspect it.
        </p>
      </div>

      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3 text-[11px] text-[var(--text-muted)]">
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-emerald-500" /> Target Met
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-indigo-400" /> Partial Study
            </span>
            <span className="inline-flex items-center gap-1">
              <Coins className="h-3 w-3 text-amber-500" /> Coins Earned
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                setMonthCursor((prev) =>
                  prev.month === 0
                    ? { year: prev.year - 1, month: 11 }
                    : { year: prev.year, month: prev.month - 1 }
                )
              }
              className="rounded-lg border border-[var(--border-subtle)] p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
              aria-label="Previous month"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="min-w-[130px] text-center text-xs font-semibold text-[var(--text-primary)]">
              {monthLabel}
            </span>
            <button
              type="button"
              onClick={() =>
                setMonthCursor((prev) =>
                  prev.month === 11
                    ? { year: prev.year + 1, month: 0 }
                    : { year: prev.year, month: prev.month + 1 }
                )
              }
              className="rounded-lg border border-[var(--border-subtle)] p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
              aria-label="Next month"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-medium text-[var(--text-muted)]">
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
            <div key={d} className="py-1">
              {d}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1.5">
          {cells.map((cell, idx) => {
            if (!cell.day || !cell.dateStr) {
              return <div key={`empty-${idx}`} className="h-20 rounded-lg" />;
            }
            const record = calendarMap[cell.dateStr];
            const isSelected = selectedDay?.date === cell.dateStr;
            const isToday = data.today.date === cell.dateStr;
            const dayCoins = coinsByDate[cell.dateStr] || 0;
            const hasBacklog = record && record.total_tasks > record.completed_tasks;

            return (
              <button
                key={cell.dateStr}
                type="button"
                disabled={!record}
                onClick={() => handleSelectDate(cell.dateStr!)}
                className={`flex h-20 flex-col justify-between rounded-lg border p-2 text-left transition ${
                  isSelected
                    ? "border-indigo-500 bg-indigo-500/10"
                    : record
                      ? "border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 hover:border-[var(--border-strong)]"
                      : "border-transparent bg-[var(--bg-subtle)]/20 opacity-45 cursor-default"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`font-mono-tabular text-xs font-medium ${
                      isToday ? "text-indigo-500 font-semibold" : "text-[var(--text-primary)]"
                    }`}
                  >
                    {cell.day}
                  </span>
                  <div className="flex items-center gap-1">
                    {dayCoins > 0 && (
                      <span className="text-[10px] font-semibold text-amber-500">
                        +{dayCoins}c
                      </span>
                    )}
                    {record?.target_met ? (
                      <span className="h-2 w-2 rounded-full bg-emerald-500" />
                    ) : record && record.total_seconds > 0 ? (
                      <span className="h-1.5 w-1.5 rounded-full bg-indigo-400" />
                    ) : null}
                  </div>
                </div>

                {record && (
                  <div className="flex items-end justify-between text-[10px]">
                    <span className="font-mono-tabular font-medium text-[var(--text-secondary)]">
                      {record.hours > 0 ? `${record.hours}h` : "0h"}
                    </span>
                    {hasBacklog && (
                      <span className="text-amber-500" title="Pending/Backlog tasks">
                        {record.total_tasks - record.completed_tasks}p
                      </span>
                    )}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {selectedDay && (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                {formatDisplayDate(selectedDay.date)}
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Studied {formatDurationShort(selectedDay.studied_seconds)} · Score{" "}
                {selectedDay.daily_score.score}/100 · Coins +{selectedDay.coin_summary.coins_earned_on_date} · Revision:{" "}
                {selectedDay.revision_topic || "—"}
              </p>
            </div>
            <div className="text-xs font-medium text-[var(--text-secondary)]">
              {selectedDay.completed_tasks_count}/{selectedDay.tasks.length} tasks completed
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-6">
            {(["dsa", "deep_learning", "advanced_ml", "sql", "english", "other"] as const).map(
              (k) => (
                <div
                  key={k}
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 text-xs"
                >
                  <div className="text-[10px] text-[var(--text-muted)]">{SUBJECT_LABELS[k]}</div>
                  <div className="font-mono-tabular font-semibold text-[var(--text-primary)]">
                    {formatDurationShort(selectedDay.subject_seconds[k] || 0)}
                  </div>
                </div>
              )
            )}
          </div>

          {selectedDay.tasks.length > 0 && (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {selectedDay.tasks.map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 px-3 py-2 text-xs"
                >
                  <span
                    className={
                      t.status === "completed"
                        ? "text-[var(--text-primary)]"
                        : "text-[var(--text-muted)]"
                    }
                  >
                    {t.title}
                    {t.dsa_details?.question_name ? ` — ${t.dsa_details.question_name}` : ""}
                  </span>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-medium capitalize ${
                      t.status === "completed"
                        ? "bg-emerald-500/10 text-emerald-500"
                        : "bg-[var(--bg-surface)] text-[var(--text-muted)]"
                    }`}
                  >
                    {t.status}
                  </span>
                </div>
              ))}
            </div>
          )}

          {selectedDay.notes && (
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 p-3 text-xs text-[var(--text-secondary)]">
              Daily Notes: {selectedDay.notes}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
