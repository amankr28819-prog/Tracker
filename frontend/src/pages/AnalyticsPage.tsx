import React, { useEffect, useMemo, useState } from "react";
import {
  BarChart3,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  PieChart,
  Target,
  TrendingUp,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api } from "../api";
import { EmptyState, PageHeader, PageSkeleton } from "../components/ui/Feedback";
import { EmptyEntriesIllustration } from "../components/ui/Illustrations";
import { SubjectIconBadge, getSubjectMeta } from "../components/ui/SubjectMeta";
import type {
  AnalyticsPayload,
  AnalyticsRangeType,
  DayPayload,
  SemesterPeriodFilter,
} from "../types";
import { formatDisplayDate, formatDurationShort } from "../utils/time";

const SUBJECT_COLORS: Record<string, string> = {
  dsa: "#6366f1",
  deep_learning: "#8b5cf6",
  advanced_ml: "#06b6d4",
  sql: "#10b981",
  english: "#f97316",
  other: "#0ea5e9",
};

const SUBJECT_LABELS: Record<string, string> = {
  dsa: "DSA",
  deep_learning: "Deep Learning",
  advanced_ml: "Advanced ML",
  sql: "SQL",
  english: "English",
  other: "Other",
};

const FILTER_OPTIONS: Array<{ value: AnalyticsRangeType; label: string }> = [
  { value: "today", label: "Today" },
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
  { value: "all", label: "All time" },
  { value: "custom", label: "Custom range" },
];

function secToHours(sec: number): string {
  return `${(sec / 3600).toFixed(1)} hrs`;
}

export const AnalyticsPage: React.FC = () => {
  const [rangeType, setRangeType] = useState<AnalyticsRangeType>("all");
  const [period, setPeriod] = useState<SemesterPeriodFilter>("all");
  const [customStart, setCustomStart] = useState("2026-12-03");
  const [customEnd, setCustomEnd] = useState("2026-12-03");
  const [data, setData] = useState<AnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedDay, setSelectedDay] = useState<DayPayload | null>(null);
  const [monthCursor, setMonthCursor] = useState<{ year: number; month: number }>({
    year: 2026,
    month: 11,
  });

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const res = await api.getAnalytics({
          rangeType,
          period,
          startDate: rangeType === "custom" ? customStart : undefined,
          endDate: rangeType === "custom" ? customEnd : undefined,
        });
        setData(res);
        const [y, m] = res.today.date.split("-").map(Number);
        setMonthCursor({ year: y, month: m - 1 });
        if (rangeType !== "custom") {
          setCustomEnd(res.today.date);
        }
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [rangeType, period, customStart, customEnd]);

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

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="Insights & Breakdown"
          icon={
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-indigo-500/20 bg-indigo-500/10 text-indigo-500">
              <BarChart3 className="h-5 w-5" />
            </div>
          }
          title="Analytics & Calendar"
          description="Clear breakdown of your daily, weekly, subject, and lifetime study progress."
        />
        <PageSkeleton cards={4} />
      </div>
    );
  }

  if (!data) return null;

  const hasRangeStudyData = data.filter.total_seconds > 0;
  const hasWeeklyStudyData = data.weekly.total_seconds > 0;

  const targetChartData = [
    {
      name: "Planned Target",
      hours: data.target_completion.target_hours,
      fill: "#94a3b8",
    },
    {
      name: "Checklist + Stopwatch",
      hours: data.target_completion.checklist_stopwatch_hours,
      fill: "#6366f1",
    },
    {
      name: "Extra Study",
      hours: data.target_completion.extra_hours,
      fill: "#0ea5e9",
    },
    {
      name: "Total Actual",
      hours: data.target_completion.total_actual_hours,
      fill: "#10b981",
    },
  ];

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

  const tooltipStyle = {
    backgroundColor: "var(--bg-surface)",
    borderColor: "var(--border-subtle)",
    borderRadius: "12px",
    boxShadow: "var(--shadow-card)",
    fontSize: "12px",
    color: "var(--text-primary)",
  };

  return (
    <div className="space-y-6">
      {/* Header & Date Range Filter */}
      <PageHeader
        eyebrow="Insights & Breakdown"
        icon={
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-indigo-500/20 bg-indigo-500/10 text-indigo-500">
            <BarChart3 className="h-5 w-5" />
          </div>
        }
        title="Analytics & Calendar"
        description="Clear breakdown of your daily, weekly, subject, and lifetime study progress."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1 shadow-xs">
              {(
                [
                  { value: "all", label: "All-Time" },
                  { value: "holiday", label: "Holiday" },
                  { value: "semester4", label: "Semester 4" },
                ] as Array<{ value: SemesterPeriodFilter; label: string }>
              ).map((p) => (
                <button
                  key={p.value}
                  type="button"
                  onClick={() => setPeriod(p.value)}
                  className={`btn-press rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                    period === p.value
                      ? "bg-[var(--bg-subtle)] text-[var(--text-primary)]"
                      : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => api.downloadExport("analytics_json", "tracker_analytics.json")}
              className="btn-press inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <Download className="h-3.5 w-3.5" />
              Export JSON
            </button>
          </div>
        }
      />

      {/* Range Pills Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1 shadow-xs">
          {FILTER_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setRangeType(opt.value)}
              className={`btn-press rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                rangeType === opt.value
                  ? "bg-indigo-600 text-white shadow-xs"
                  : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {rangeType === "custom" && (
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs text-[var(--text-primary)]"
            />
            <span className="text-xs text-[var(--text-muted)]">to</span>
            <input
              type="date"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs text-[var(--text-primary)]"
            />
          </div>
        )}
      </div>

      {/* E. Total Study Time Since 3 December */}
      <section className="tracker-card p-5 space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
              My Total Study Time Since 3 December
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Combined hours from completed checklist tasks, stopwatches, and manual extra study entries.
            </p>
          </div>
          <div className="rounded-xl border border-indigo-500/25 bg-indigo-500/5 px-4 py-2 text-right">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Lifetime Total
            </span>
            <div className="font-mono-tabular text-xl font-semibold text-indigo-500">
              {secToHours(data.lifetime.total_seconds)}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {(["dsa", "deep_learning", "advanced_ml", "sql", "english"] as const).map((key) => (
            <div
              key={key}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/55 p-3"
            >
              <div className="flex items-center gap-2 text-[11px] font-medium text-[var(--text-muted)]">
                <SubjectIconBadge subjectKey={key} size="sm" />
                <span className="truncate">{SUBJECT_LABELS[key]}</span>
              </div>
              <div className="font-mono-tabular mt-2 text-base font-semibold text-[var(--text-primary)]">
                {secToHours(data.lifetime.by_subject_seconds[key] || 0)}
              </div>
            </div>
          ))}
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/55 p-3">
            <div className="flex items-center gap-2 text-[11px] font-medium text-[var(--text-muted)]">
              <SubjectIconBadge subjectKey="other" size="sm" />
              <span className="truncate">Additional / Extra</span>
            </div>
            <div className="font-mono-tabular mt-2 text-base font-semibold text-[var(--text-primary)]">
              {secToHours(data.lifetime.extra_seconds)}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 border-t border-[var(--border-subtle)] pt-3 text-xs sm:grid-cols-5">
          <div>
            <span className="text-[var(--text-muted)]">Today:</span>{" "}
            <strong className="font-mono-tabular text-[var(--text-primary)]">
              {secToHours(data.today.studied_seconds)}
            </strong>
          </div>
          <div>
            <span className="text-[var(--text-muted)]">{data.monthly.month_label}:</span>{" "}
            <strong className="font-mono-tabular text-[var(--text-primary)]">
              {secToHours(data.monthly.total_seconds)}
            </strong>
          </div>
          <div>
            <span className="text-[var(--text-muted)]">DSA Questions:</span>{" "}
            <strong className="font-mono-tabular text-[var(--text-primary)]">
              {data.lifetime.completed_dsa_questions} ({data.lifetime.completed_revision_questions} rev)
            </strong>
          </div>
          <div>
            <span className="text-[var(--text-muted)]">Task Completion:</span>{" "}
            <strong className="font-mono-tabular text-emerald-500">
              {data.lifetime.task_completion_percent}%
            </strong>
          </div>
          <div>
            <span className="text-[var(--text-muted)]">Study Streak:</span>{" "}
            <strong className="font-mono-tabular text-[var(--text-primary)]">
              {data.lifetime.streak_days} days
            </strong>
          </div>
        </div>
      </section>

      {/* Chart A & Chart B */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* A. Daily Study Time */}
        <section className="tracker-card p-5 space-y-3">
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-indigo-500/20 bg-indigo-500/10 text-indigo-500">
              <Clock className="h-4 w-4" />
            </span>
            <div>
              <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                How Much Did I Study Each Day?
              </h2>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Daily total study duration in hours for {formatDisplayDate(data.filter.start_date)} –{" "}
                {formatDisplayDate(data.filter.end_date)}.
              </p>
            </div>
          </div>

          {!hasRangeStudyData ? (
            <EmptyState
              illustration={<EmptyEntriesIllustration className="h-16 w-20" />}
              title="No study time recorded in this period"
              description="Complete a task, run a stopwatch, or add extra study time to see daily bars here."
            />
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.daily_series} margin={{ top: 10, right: 12, left: 4, bottom: 18 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: "var(--text-muted)", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    label={{
                      value: "Date",
                      position: "insideBottom",
                      offset: -10,
                      fill: "var(--text-muted)",
                      fontSize: 11,
                    }}
                  />
                  <YAxis
                    tick={{ fill: "var(--text-muted)", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    width={42}
                    label={{
                      value: "Hours",
                      angle: -90,
                      position: "insideLeft",
                      fill: "var(--text-muted)",
                      fontSize: 11,
                    }}
                  />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(value: number, name: string) => [`${value} hrs`, name]}
                  />
                  <Legend wrapperStyle={{ fontSize: "11px", paddingTop: "8px" }} />
                  <Bar
                    dataKey="total_hours"
                    name="Total Study (hrs)"
                    fill="#6366f1"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        {/* B. Subject-wise Study Distribution */}
        <section className="tracker-card p-5 space-y-3">
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-violet-500/20 bg-violet-500/10 text-violet-500">
              <PieChart className="h-4 w-4" />
            </span>
            <div>
              <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                Where Did My Study Time Go?
              </h2>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Hours and percentage share across DSA, Deep Learning, Advanced ML, SQL, English, and Other.
              </p>
            </div>
          </div>

          {!hasRangeStudyData ? (
            <EmptyState
              illustration={<EmptyEntriesIllustration className="h-16 w-20" />}
              title="No subject breakdown available yet"
              description="Log study time in any subject to compare how your hours are distributed."
            />
          ) : (
            <div className="space-y-3">
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.subject_distribution}
                    layout="vertical"
                    margin={{ top: 5, right: 20, left: 10, bottom: 16 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" horizontal={false} />
                    <XAxis
                      type="number"
                      tick={{ fill: "var(--text-muted)", fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      label={{
                        value: "Study Hours (hrs)",
                        position: "insideBottom",
                        offset: -10,
                        fill: "var(--text-muted)",
                        fontSize: 11,
                      }}
                    />
                    <YAxis
                      type="category"
                      dataKey="name"
                      tick={{ fill: "var(--text-secondary)", fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      width={96}
                    />
                    <Tooltip
                      contentStyle={tooltipStyle}
                      formatter={(
                        value: number,
                        _name: string,
                        item: { payload?: { percentage?: number } }
                      ) => [`${value} hrs (${item.payload?.percentage ?? 0}%)`, "Study Time"]}
                    />
                    <Bar dataKey="hours" name="Study Hours" radius={[0, 6, 6, 0]}>
                      {data.subject_distribution.map((entry) => (
                        <Cell
                          key={entry.key}
                          fill={SUBJECT_COLORS[entry.key] || "#6366f1"}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="grid grid-cols-2 gap-2 text-[11px] sm:grid-cols-3">
                {data.subject_distribution.map((s) => (
                  <div
                    key={s.key}
                    className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/55 px-2.5 py-1.5"
                  >
                    <span className="flex items-center gap-1.5 truncate text-[var(--text-secondary)]">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: SUBJECT_COLORS[s.key] || "#6366f1" }}
                      />
                      <span className="truncate">{s.name}</span>
                    </span>
                    <span className="font-mono-tabular shrink-0 font-semibold text-[var(--text-primary)]">
                      {s.hours}h ({s.percentage}%)
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Chart C & Chart D */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* C. Weekly Study Progress (Actual vs Target) */}
        <section className="tracker-card p-5 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex items-start gap-2.5">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-cyan-500/20 bg-cyan-500/10 text-cyan-500">
                <TrendingUp className="h-4 w-4" />
              </span>
              <div>
                <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                  My Weekly Study Progress
                </h2>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                  Compares actual hours studied against your daily target over the last 7 days.
                </p>
              </div>
            </div>
            <div className="text-right text-xs">
              <div className="font-mono-tabular font-semibold text-[var(--text-primary)]">
                {secToHours(data.weekly.total_seconds)}
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">
                Avg {formatDurationShort(data.weekly.daily_average_seconds)}/day
              </div>
            </div>
          </div>

          {!hasWeeklyStudyData ? (
            <EmptyState
              illustration={<EmptyEntriesIllustration className="h-16 w-20" />}
              title="No weekly study data yet"
              description="Your actual vs. planned daily comparison will appear once you log study time."
            />
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.weekly.days} margin={{ top: 10, right: 12, left: 4, bottom: 18 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: "var(--text-muted)", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    label={{
                      value: "Date",
                      position: "insideBottom",
                      offset: -10,
                      fill: "var(--text-muted)",
                      fontSize: 11,
                    }}
                  />
                  <YAxis
                    tick={{ fill: "var(--text-muted)", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    width={42}
                    label={{
                      value: "Hours",
                      angle: -90,
                      position: "insideLeft",
                      fill: "var(--text-muted)",
                      fontSize: 11,
                    }}
                  />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(value: number, name: string) => [`${value} hrs`, name]}
                  />
                  <Legend wrapperStyle={{ fontSize: "11px", paddingTop: "8px" }} />
                  <Bar
                    dataKey="hours"
                    name="Actual Study (hrs)"
                    fill="#6366f1"
                    radius={[6, 6, 0, 0]}
                  />
                  <Bar
                    dataKey="target_hours"
                    name="Planned Target (hrs)"
                    fill="#94a3b8"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        {/* D. Study Target Completion */}
        <section className="tracker-card p-5 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex items-start gap-2.5">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-emerald-500/20 bg-emerald-500/10 text-emerald-500">
                <Target className="h-4 w-4" />
              </span>
              <div>
                <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                  How Much of My Daily Target Did I Complete?
                </h2>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                  Planned target vs. checklist/stopwatch and extra study hours (exceeding 100% is supported).
                </p>
              </div>
            </div>
            <div className="text-right">
              <div
                className={`font-mono-tabular text-lg font-semibold ${
                  data.target_completion.completion_percent >= 100
                    ? "text-emerald-500"
                    : "text-indigo-500"
                }`}
              >
                {data.target_completion.completion_percent}%
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">Target Completion</div>
            </div>
          </div>

          {!hasRangeStudyData ? (
            <EmptyState
              illustration={<EmptyEntriesIllustration className="h-16 w-20" />}
              title="No target completion data in this period"
              description="Log checklist tasks, stopwatch sessions, or extra hours to compare against your target."
            />
          ) : (
            <div className="space-y-3">
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={targetChartData} margin={{ top: 10, right: 12, left: 4, bottom: 16 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" vertical={false} />
                    <XAxis
                      dataKey="name"
                      tick={{ fill: "var(--text-muted)", fontSize: 10 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: "var(--text-muted)", fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      width={42}
                      label={{
                        value: "Hours",
                        angle: -90,
                        position: "insideLeft",
                        fill: "var(--text-muted)",
                        fontSize: 11,
                      }}
                    />
                    <Tooltip
                      contentStyle={tooltipStyle}
                      formatter={(value: number) => [`${value} hrs`, "Duration"]}
                    />
                    <Bar dataKey="hours" name="Hours" radius={[6, 6, 0, 0]}>
                      {targetChartData.map((item) => (
                        <Cell key={item.name} fill={item.fill} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="grid grid-cols-2 gap-2 text-[11px] sm:grid-cols-4">
                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/55 p-2.5">
                  <div className="text-[var(--text-muted)]">Target</div>
                  <div className="font-mono-tabular font-semibold text-[var(--text-primary)]">
                    {data.target_completion.target_hours} hrs
                  </div>
                </div>
                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/55 p-2.5">
                  <div className="text-[var(--text-muted)]">Checklist + SW</div>
                  <div className="font-mono-tabular font-semibold text-[var(--text-primary)]">
                    {data.target_completion.checklist_stopwatch_hours} hrs
                  </div>
                </div>
                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/55 p-2.5">
                  <div className="text-[var(--text-muted)]">Extra Hours</div>
                  <div className="font-mono-tabular font-semibold text-emerald-500">
                    {data.target_completion.extra_hours} hrs
                  </div>
                </div>
                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/55 p-2.5">
                  <div className="text-[var(--text-muted)]">Total Actual</div>
                  <div className="font-mono-tabular font-semibold text-indigo-500">
                    {data.target_completion.total_actual_hours} hrs
                  </div>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Weekly Report Summary + Score & Consistency */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="tracker-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                Weekly Report
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                {formatDisplayDate(data.weekly.start_date)} – {formatDisplayDate(data.weekly.end_date)}
              </p>
            </div>
            {data.weekly.delta_vs_prev_week_percent !== null && (
              <span
                className={`rounded-full px-2.5 py-0.5 font-mono-tabular text-[11px] font-medium ${
                  data.weekly.delta_vs_prev_week_percent >= 0
                    ? "bg-emerald-500/10 text-emerald-500"
                    : "bg-amber-500/10 text-amber-500"
                }`}
              >
                {data.weekly.delta_vs_prev_week_percent >= 0 ? "+" : ""}
                {data.weekly.delta_vs_prev_week_percent}% vs last week
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-3">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/55 p-3">
              <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                Weekly Total
              </div>
              <div className="font-mono-tabular mt-1 font-semibold text-[var(--text-primary)]">
                {secToHours(data.weekly.total_seconds)}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/55 p-3">
              <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                Avg Score
              </div>
              <div className="font-mono-tabular mt-1 font-semibold text-indigo-500">
                {data.weekly.average_score} / 100
              </div>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/55 p-3">
              <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                Consistency
              </div>
              <div className="font-mono-tabular mt-1 font-semibold text-emerald-500">
                {data.weekly.consistency_percent}%
              </div>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/55 p-3">
              <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                DSA Qs / Rev
              </div>
              <div className="font-mono-tabular mt-1 font-semibold text-[var(--text-primary)]">
                {data.weekly.completed_dsa_questions} / {data.weekly.completed_revisions}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/55 p-3">
              <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                Coins Earned
              </div>
              <div className="font-mono-tabular mt-1 font-semibold text-amber-500">
                +{data.weekly.coins_earned}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/55 p-3">
              <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                Backlog Created / Done
              </div>
              <div className="font-mono-tabular mt-1 font-semibold text-[var(--text-primary)]">
                {data.weekly.backlog_created} / {data.weekly.backlog_completed}
              </div>
            </div>
          </div>
        </div>

        <div className="tracker-card p-5 space-y-3">
          <div>
            <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
              Daily Study Score History
            </h2>
            <p className="text-xs text-[var(--text-muted)]">{data.scores.formula}</p>
          </div>
          <div className="grid grid-cols-3 gap-2.5 text-xs">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/55 p-3">
              <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                Today
              </div>
              <div className="font-mono-tabular mt-1 text-base font-semibold text-indigo-500">
                {data.scores.today_score}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/55 p-3">
              <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                Yesterday
              </div>
              <div className="font-mono-tabular mt-1 text-base font-semibold text-[var(--text-primary)]">
                {data.scores.yesterday_score}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/55 p-3">
              <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                Best Score
              </div>
              <div className="font-mono-tabular mt-1 text-base font-semibold text-emerald-500">
                {data.scores.best_score ? data.scores.best_score.score : "—"}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Study Calendar */}
      <section className="tracker-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-indigo-500/20 bg-indigo-500/10 text-indigo-500">
              <CalendarDays className="h-4 w-4" />
            </span>
            <div>
              <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                Study Calendar
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Click any recorded day to view its tasks, subject breakdown, DSA questions, extra study, and notes.
              </p>
            </div>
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
              className="btn-press rounded-xl border border-[var(--border-subtle)] p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
              aria-label="Previous month"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="min-w-[130px] text-center font-display text-xs font-semibold text-[var(--text-primary)]">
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
              className="btn-press rounded-xl border border-[var(--border-subtle)] p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
              aria-label="Next month"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
            <div key={d} className="py-1">
              {d}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1.5">
          {cells.map((cell, idx) => {
            if (!cell.day || !cell.dateStr) {
              return <div key={`empty-${idx}`} className="h-16 rounded-xl" />;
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
                className={`flex h-16 flex-col justify-between rounded-xl border p-2 text-left transition ${
                  isSelected
                    ? "border-indigo-500 bg-indigo-500/10 ring-1 ring-indigo-500/25"
                    : record
                      ? "border-[var(--border-subtle)] bg-[var(--bg-subtle)]/45 hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)]/45"
                      : "cursor-default border-transparent bg-[var(--bg-subtle)]/20 opacity-50"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`font-mono-tabular text-xs font-medium ${
                      isToday ? "font-bold text-indigo-500" : "text-[var(--text-primary)]"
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
                  <div className="font-mono-tabular text-[11px] font-medium text-[var(--text-secondary)]">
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
                <div className="font-display text-sm font-semibold text-[var(--text-primary)]">
                  {formatDisplayDate(selectedDay.date)}
                </div>
                <div className="text-xs text-[var(--text-muted)]">
                  Total {formatDurationShort(selectedDay.studied_seconds)} (Checklist:{" "}
                  {formatDurationShort(selectedDay.checklist_seconds)} · Stopwatch:{" "}
                  {formatDurationShort(selectedDay.stopwatch_seconds)} · Extra:{" "}
                  {formatDurationShort(selectedDay.extra_seconds)}) · Revision:{" "}
                  {selectedDay.revision_topic || "—"}
                </div>
              </div>
              <div className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1 text-xs font-medium text-[var(--text-secondary)]">
                {selectedDay.completed_tasks_count}/{selectedDay.tasks.length} tasks completed
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
              {(["dsa", "deep_learning", "advanced_ml", "sql", "english", "other"] as const).map(
                (k) => {
                  const sMeta = getSubjectMeta(k);
                  return (
                    <div
                      key={k}
                      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2 text-[11px]"
                    >
                      <div className="flex items-center gap-1.5">
                        <SubjectIconBadge subjectKey={k} size="sm" />
                        <span className="truncate text-[var(--text-muted)]">{sMeta.label}</span>
                      </div>
                      <div className="font-mono-tabular mt-1.5 font-semibold text-[var(--text-primary)]">
                        {formatDurationShort(selectedDay.subject_seconds[k] || 0)}
                      </div>
                    </div>
                  );
                }
              )}
            </div>

            {selectedDay.tasks.length > 0 && (
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {selectedDay.tasks.map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs"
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
                      className={`rounded-full px-2 py-0.5 text-[10px] font-medium capitalize ${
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
            )}

            {selectedDay.notes && (
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-xs text-[var(--text-secondary)]">
                Notes: {selectedDay.notes}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
};
