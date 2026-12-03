import React, { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api } from "../api";
import type { AnalyticsPayload, DayPayload } from "../types";
import { formatDisplayDate, formatDurationShort } from "../utils/time";

const SUBJECT_LABELS: Record<string, string> = {
  dsa: "DSA",
  deep_learning: "Deep Learning",
  advanced_ml: "Advanced ML",
  sql: "SQL",
  english: "English",
};

function secToHours(sec: number): string {
  return `${(sec / 3600).toFixed(1)}h`;
}

export const AnalyticsPage: React.FC = () => {
  const [data, setData] = useState<AnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedDay, setSelectedDay] = useState<DayPayload | null>(null);
  const [monthCursor, setMonthCursor] = useState<{ year: number; month: number }>({
    year: 2026,
    month: 11,
  });

  useEffect(() => {
    const load = async () => {
      try {
        const res = await api.getAnalytics();
        setData(res);
        const [y, m] = res.today.date.split("-").map(Number);
        setMonthCursor({ year: y, month: m - 1 });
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
    try {
      const detail = await api.getDay(dateStr);
      setSelectedDay(detail);
    } catch {
      // ignore unavailable day
    }
  };

  if (loading || !data) {
    return (
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center text-xs text-[var(--text-muted)]">
        Loading analytics...
      </div>
    );
  }

  const subjectChartData = Object.entries(data.weekly.by_subject_seconds).map(
    ([key, sec]) => ({
      name: SUBJECT_LABELS[key] || key,
      hours: Number((sec / 3600).toFixed(2)),
    })
  );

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
        <h1 className="text-xl font-semibold text-[var(--text-primary)]">
          Analytics &amp; Calendar
        </h1>
        <p className="mt-1 text-xs text-[var(--text-secondary)]">
          Daily, weekly, monthly, and lifetime study totals since {formatDisplayDate(data.lifetime.start_date)}.
        </p>
      </div>

      {/* Overview Metrics */}
      <section className="space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
          Lifetime &amp; Period Totals
        </h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <div className="text-[11px] text-[var(--text-muted)]">Lifetime Hours</div>
            <div className="mt-1 font-mono-tabular text-xl font-semibold text-[var(--text-primary)]">
              {secToHours(data.lifetime.total_seconds)}
            </div>
          </div>
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <div className="text-[11px] text-[var(--text-muted)]">Today</div>
            <div className="mt-1 font-mono-tabular text-xl font-semibold text-[var(--text-primary)]">
              {secToHours(data.today.studied_seconds)}
            </div>
          </div>
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <div className="text-[11px] text-[var(--text-muted)]">This Week</div>
            <div className="mt-1 font-mono-tabular text-xl font-semibold text-[var(--text-primary)]">
              {secToHours(data.weekly.total_seconds)}
            </div>
          </div>
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <div className="text-[11px] text-[var(--text-muted)]">{data.monthly.month_label}</div>
            <div className="mt-1 font-mono-tabular text-xl font-semibold text-[var(--text-primary)]">
              {secToHours(data.monthly.total_seconds)}
            </div>
          </div>
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <div className="text-[11px] text-[var(--text-muted)]">Daily Average</div>
            <div className="mt-1 font-mono-tabular text-xl font-semibold text-[var(--text-primary)]">
              {secToHours(data.lifetime.daily_average_seconds)}
            </div>
          </div>
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <div className="text-[11px] text-[var(--text-muted)]">Task Completion</div>
            <div className="mt-1 font-mono-tabular text-xl font-semibold text-emerald-500">
              {data.lifetime.task_completion_percent}%
            </div>
          </div>
        </div>

        {/* Subject Totals + DSA Counts */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
          {(["dsa", "deep_learning", "advanced_ml", "sql", "english"] as const).map((key) => (
            <div
              key={key}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5"
            >
              <div className="text-[11px] text-[var(--text-muted)]">
                {SUBJECT_LABELS[key]}
              </div>
              <div className="mt-1 font-mono-tabular text-base font-semibold text-[var(--text-primary)]">
                {secToHours(data.lifetime.by_subject_seconds[key] || 0)}
              </div>
            </div>
          ))}
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
            <div className="text-[11px] text-[var(--text-muted)]">DSA Qs Done</div>
            <div className="mt-1 font-mono-tabular text-base font-semibold text-[var(--text-primary)]">
              {data.lifetime.completed_dsa_questions}
            </div>
          </div>
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
            <div className="text-[11px] text-[var(--text-muted)]">Revision Qs</div>
            <div className="mt-1 font-mono-tabular text-base font-semibold text-[var(--text-primary)]">
              {data.lifetime.completed_revision_questions}
            </div>
          </div>
        </div>
      </section>

      {/* Weekly Report + Charts */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Weekly Report
            </h2>
            <p className="text-[11px] text-[var(--text-muted)]">
              {formatDisplayDate(data.weekly.start_date)} –{" "}
              {formatDisplayDate(data.weekly.end_date)}
            </p>
          </div>

          <div className="space-y-2.5 text-xs">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
              <span className="text-[var(--text-secondary)]">Total Study Hours</span>
              <span className="font-mono-tabular font-semibold text-[var(--text-primary)]">
                {secToHours(data.weekly.total_seconds)}
              </span>
            </div>
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
              <span className="text-[var(--text-secondary)]">Daily Average</span>
              <span className="font-mono-tabular font-semibold text-[var(--text-primary)]">
                {formatDurationShort(data.weekly.daily_average_seconds)}
              </span>
            </div>
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
              <span className="text-[var(--text-secondary)]">Most Productive Day</span>
              <span className="font-mono-tabular font-semibold text-[var(--text-primary)]">
                {data.weekly.most_productive_day &&
                data.weekly.most_productive_day.total_seconds > 0
                  ? `${formatDisplayDate(data.weekly.most_productive_day.date)} (${data.weekly.most_productive_day.hours}h)`
                  : "—"}
              </span>
            </div>
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
              <span className="text-[var(--text-secondary)]">DSA Questions Solved</span>
              <span className="font-mono-tabular font-semibold text-[var(--text-primary)]">
                {data.weekly.completed_dsa_questions}
              </span>
            </div>
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
              <span className="text-[var(--text-secondary)]">Study Streak</span>
              <span className="font-mono-tabular font-semibold text-[var(--text-primary)]">
                {data.lifetime.streak_days} days
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-secondary)]">Backlog Remaining</span>
              <span className="font-mono-tabular font-semibold text-amber-500">
                {data.weekly.backlog_remaining}
              </span>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <h2 className="mb-3 text-sm font-semibold text-[var(--text-primary)]">
            Last 7 Days (Hours)
          </h2>
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.weekly.days}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: "var(--text-muted)", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: "var(--text-muted)", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={30}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    borderRadius: "8px",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="hours" name="Hours" fill="#6366f1" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <h2 className="mb-3 text-sm font-semibold text-[var(--text-primary)]">
            Subject Distribution (This Week)
          </h2>
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={subjectChartData} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" horizontal={false} />
                <XAxis
                  type="number"
                  tick={{ fill: "var(--text-muted)", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  tick={{ fill: "var(--text-secondary)", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={90}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    borderRadius: "8px",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="hours" name="Hours" fill="#10b981" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Study Calendar */}
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Study Calendar
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Click any recorded day to view its tasks, subject breakdown, DSA questions, and notes.
            </p>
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
              return <div key={`empty-${idx}`} className="h-16 rounded-lg" />;
            }
            const record = calendarMap[cell.dateStr];
            const isSelected = selectedDay?.date === cell.dateStr;
            const isToday = data.today.date === cell.dateStr;
            return (
              <button
                key={cell.dateStr}
                type="button"
                disabled={!record}
                onClick={() => handleSelectDate(cell.dateStr!)}
                className={`flex h-16 flex-col justify-between rounded-lg border p-2 text-left transition ${
                  isSelected
                    ? "border-indigo-500 bg-indigo-500/10"
                    : record
                      ? "border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 hover:border-[var(--border-strong)]"
                      : "border-transparent bg-[var(--bg-subtle)]/20 opacity-50 cursor-default"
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
                  {record?.target_met ? (
                    <span className="h-2 w-2 rounded-full bg-emerald-500" title="Daily target met" />
                  ) : record && record.total_seconds > 0 ? (
                    <span className="h-1.5 w-1.5 rounded-full bg-indigo-400" title="Studied" />
                  ) : null}
                </div>
                {record && (
                  <div className="font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                    {record.hours > 0 ? `${record.hours}h` : "0h"}
                  </div>
                )}
              </button>
            );
          })}
        </div>

        {selectedDay && (
          <div className="mt-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-sm font-semibold text-[var(--text-primary)]">
                  {formatDisplayDate(selectedDay.date)}
                </div>
                <div className="text-xs text-[var(--text-muted)]">
                  Studied {formatDurationShort(selectedDay.studied_seconds)} · Revision Topic:{" "}
                  {selectedDay.revision_topic || "—"}
                </div>
              </div>
              <div className="text-xs font-medium text-[var(--text-secondary)]">
                {selectedDay.completed_tasks_count}/{selectedDay.tasks.length} tasks completed
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              {(["dsa", "deep_learning", "advanced_ml", "sql", "english"] as const).map((k) => (
                <div
                  key={k}
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[11px]"
                >
                  <div className="text-[var(--text-muted)]">{SUBJECT_LABELS[k]}</div>
                  <div className="font-mono-tabular font-semibold text-[var(--text-primary)]">
                    {formatDurationShort(selectedDay.subject_seconds[k] || 0)}
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {selectedDay.tasks.map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs"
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
                        : "bg-[var(--bg-subtle)] text-[var(--text-muted)]"
                    }`}
                  >
                    {t.status}
                  </span>
                </div>
              ))}
            </div>

            {selectedDay.notes && (
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-xs text-[var(--text-secondary)]">
                Notes: {selectedDay.notes}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
};
