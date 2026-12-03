import React, { useEffect, useState } from "react";
import {
  Archive,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Circle,
  Clock,
  Edit3,
  Flame,
  Maximize2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Save,
  Trash2,
} from "lucide-react";
import { api } from "../api";
import { useStudy } from "../context/StudyContext";
import type { ManualStudyEntry, NavPage } from "../types";
import { ExtraStudyModal } from "../components/ExtraStudyModal";
import { ConfirmModal } from "../components/ConfirmModal";
import {
  formatDisplayDate,
  formatDurationShort,
  formatHMS,
  formatMinutesAsHours,
  formatWeekday,
  getGreeting,
  getLiveTimerSeconds,
} from "../utils/time";

interface DashboardPageProps {
  onNavigate: (page: NavPage) => void;
}

const SUBJECT_TO_PAGE: Record<string, NavPage> = {
  dsa: "dsa",
  deep_learning: "deep_learning",
  advanced_ml: "advanced_ml",
  sql: "sql",
  english: "english",
};

const SUBJECT_DEFAULT_TIMER: Record<string, string> = {
  dsa: "dsa",
  deep_learning: "dl_s1",
  advanced_ml: "advanced_ml",
  sql: "sql",
  english: "english",
};

export const DashboardPage: React.FC<DashboardPageProps> = ({ onNavigate }) => {
  const {
    dayData,
    settings,
    nowMs,
    liveChecklistSeconds,
    liveStopwatchSeconds,
    liveExtraSeconds,
    liveStudiedSeconds,
    liveLifetimeSeconds,
    liveRemainingSeconds,
    liveProgressPercent,
    liveSubjectSeconds,
    requestTaskToggle,
    timerAction,
    enterFocusMode,
    refreshDay,
  } = useStudy();

  const [dayNotes, setDayNotes] = useState("");
  const [notesSaving, setNotesSaving] = useState(false);
  const [notesSavedAt, setNotesSavedAt] = useState<string | null>(null);

  const [extraModalOpen, setExtraModalOpen] = useState(false);
  const [editingExtra, setEditingExtra] = useState<ManualStudyEntry | null>(null);
  const [deleteExtraTarget, setDeleteExtraTarget] = useState<ManualStudyEntry | null>(null);

  useEffect(() => {
    if (dayData) {
      setDayNotes(dayData.notes || "");
    }
  }, [dayData?.date, dayData?.notes]);

  if (!dayData || !settings) return null;

  const greeting = getGreeting(settings.timezone);
  const activeSubjects = dayData.subjects.filter((s) => {
    if (!s.enabled) return false;
    if (s.key === "sql" && !dayData.sql_progress.active_for_date) return false;
    return true;
  });

  const handleSaveNotes = async () => {
    setNotesSaving(true);
    try {
      await api.updateDayNotes(dayData.date, dayNotes);
      await refreshDay();
      setNotesSavedAt("Saved");
      setTimeout(() => setNotesSavedAt(null), 2000);
    } finally {
      setNotesSaving(false);
    }
  };

  const visualPct = Math.min(100, liveProgressPercent);
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (visualPct / 100) * circumference;

  const semDays = dayData.days_until_sem4;
  const semStarted = semDays !== null && semDays <= 0;
  const exceededTarget = liveProgressPercent > 100;

  return (
    <div className="space-y-6">
      {/* Top Hero Header */}
      <div className="flex flex-col gap-4 border-b border-[var(--border-subtle)] pb-5 md:flex-row md:items-end md:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[var(--text-muted)]">
            <span>{formatWeekday(dayData.date)}</span>
            <span>·</span>
            <span>{formatDisplayDate(dayData.date)}</span>
            <span>·</span>
            <span>Day {dayData.sql_progress.holiday_day_number} of Break</span>
          </div>
          <h1 className="mt-1.5 text-xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-2xl">
            {greeting}, {settings.user_name}
          </h1>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            {dayData.motivational_message}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Prominent + Add Extra Study Time Button */}
          <button
            type="button"
            onClick={() => {
              setEditingExtra(null);
              setExtraModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-indigo-500"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Extra Study Time
          </button>

          {/* Lifetime Study Time Since Dec 3 */}
          <div className="flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2">
            <Clock className="h-4 w-4 text-indigo-500" />
            <div>
              <div className="font-mono-tabular text-xs font-semibold text-[var(--text-primary)]">
                {(liveLifetimeSeconds / 3600).toFixed(1)}h total
              </div>
              <div className="text-[10px] text-[var(--text-muted)]">
                Since {formatDisplayDate(settings.start_date)}
              </div>
            </div>
          </div>

          {/* Study Streak */}
          <div
            className="flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2"
            title={`Consecutive days with at least ${dayData.streak_min_minutes}m studied`}
          >
            <Flame
              className={`h-4 w-4 ${
                dayData.streak_days > 0 ? "text-amber-500" : "text-[var(--text-muted)]"
              }`}
            />
            <div>
              <div className="font-mono-tabular text-xs font-semibold text-[var(--text-primary)]">
                {dayData.streak_days} {dayData.streak_days === 1 ? "day" : "days"}
              </div>
              <div className="text-[10px] text-[var(--text-muted)]">Study Streak</div>
            </div>
          </div>

          {/* Daily Study Score */}
          <div
            className="flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2"
            title={dayData.daily_score.formula}
          >
            <div>
              <div className="font-mono-tabular text-xs font-semibold text-indigo-500">
                {dayData.daily_score.today_score} / 100
              </div>
              <div className="text-[10px] text-[var(--text-muted)]">Study Score</div>
            </div>
          </div>

          {/* Weekly Consistency */}
          <div
            className="flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2"
            title={`${dayData.weekly_consistency.days_meeting_min_this_week}/7 days with ≥${dayData.weekly_consistency.consistency_min_minutes}m`}
          >
            <div>
              <div className="font-mono-tabular text-xs font-semibold text-emerald-500">
                {dayData.weekly_consistency.weekly_consistency_percent}%
              </div>
              <div className="text-[10px] text-[var(--text-muted)]">Weekly Consistency</div>
            </div>
          </div>
        </div>
      </div>

      {/* Prominent Semester 4 Countdown Banner */}
      {semDays !== null ? (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3.5">
              <div className="mt-0.5 rounded-lg bg-indigo-500/10 p-2.5 text-indigo-500">
                <CalendarClock className="h-5 w-5" />
              </div>
              <div>
                <div className="font-mono-tabular text-lg font-semibold tracking-tight text-[var(--text-primary)] sm:text-xl">
                  {semStarted
                    ? "SEMESTER 4 HAS BEGUN"
                    : `${semDays} ${semDays === 1 ? "DAY" : "DAYS"} UNTIL SEMESTER 4`}
                </div>
                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                  {semStarted
                    ? "Welcome to your 4th semester. Stay consistent with your daily tracker."
                    : `Your next semester is approaching. Starts ${formatDisplayDate(
                        dayData.semester_start_date!
                      )}.`}
                </p>
              </div>
            </div>

            <div className="w-full sm:w-56">
              <div className="mb-1.5 flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                <span>Break Elapsed</span>
                <span className="font-mono-tabular">
                  {dayData.elapsed_holiday_days} / {dayData.total_holiday_days} days (
                  {dayData.countdown_progress_percent}%)
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                <div
                  className="h-full rounded-full bg-indigo-500 transition-all duration-500"
                  style={{ width: `${dayData.countdown_progress_percent}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-between rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] px-5 py-3.5">
          <div className="text-xs text-[var(--text-secondary)]">
            Semester 4 start date is not set.
          </div>
          <button
            type="button"
            onClick={() => onNavigate("settings")}
            className="text-xs font-medium text-indigo-500 hover:underline"
          >
            Configure in Settings
          </button>
        </div>
      )}

      {/* Today's Progress Overview Card */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 lg:col-span-2">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-5">
              <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
                <svg className="h-24 w-24 -rotate-90" viewBox="0 0 100 100">
                  <circle
                    cx="50"
                    cy="50"
                    r={radius}
                    fill="none"
                    stroke="var(--bg-subtle)"
                    strokeWidth="7"
                  />
                  <circle
                    cx="50"
                    cy="50"
                    r={radius}
                    fill="none"
                    stroke={exceededTarget ? "#10b981" : "#6366f1"}
                    strokeWidth="7"
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={strokeDashoffset}
                    className="transition-all duration-500"
                  />
                </svg>
                <div className="absolute text-center">
                  <div className="font-mono-tabular text-base font-semibold text-[var(--text-primary)]">
                    {liveProgressPercent.toFixed(0)}%
                  </div>
                </div>
              </div>

              <div>
                <div className="text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]">
                  Total Actual Study Time Today
                </div>
                <div className="mt-1 font-mono-tabular text-2xl font-semibold text-[var(--text-primary)]">
                  {formatHMS(liveStudiedSeconds)}
                </div>
                <div className="mt-1 text-xs text-[var(--text-secondary)]">
                  Target:{" "}
                  <span className="font-medium text-[var(--text-primary)]">
                    {formatMinutesAsHours(dayData.daily_target_minutes)}
                  </span>{" "}
                  · Remaining:{" "}
                  <span className="font-medium text-[var(--text-primary)]">
                    {formatDurationShort(liveRemainingSeconds)}
                  </span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 sm:gap-3">
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2.5 text-center">
                <div className="font-mono-tabular text-lg font-semibold text-emerald-500">
                  {dayData.completed_tasks_count}
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">Completed</div>
              </div>
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2.5 text-center">
                <div className="font-mono-tabular text-lg font-semibold text-[var(--text-primary)]">
                  {dayData.pending_tasks_count}
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">Pending</div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate("backlog")}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2.5 text-center transition hover:border-[var(--border-strong)]"
              >
                <div
                  className={`font-mono-tabular text-lg font-semibold ${
                    dayData.backlog_pending_count > 0
                      ? "text-amber-500"
                      : "text-[var(--text-primary)]"
                  }`}
                >
                  {dayData.backlog_pending_count}
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">Backlog</div>
              </button>
            </div>
          </div>

          <div className="mt-5">
            <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  exceededTarget ? "bg-emerald-500" : "bg-indigo-500"
                }`}
                style={{ width: `${visualPct}%` }}
              />
            </div>
          </div>

          {/* Transparent Study Time Formula Breakdown */}
          <div className="mt-4 grid grid-cols-2 gap-2 border-t border-[var(--border-subtle)] pt-3.5 sm:grid-cols-4">
            <div className="rounded-lg bg-[var(--bg-subtle)] px-3 py-2">
              <div className="text-[10px] text-[var(--text-muted)]">Planned Target</div>
              <div className="font-mono-tabular text-xs font-semibold text-[var(--text-primary)]">
                {formatMinutesAsHours(dayData.daily_target_minutes)}
              </div>
            </div>
            <div className="rounded-lg bg-[var(--bg-subtle)] px-3 py-2">
              <div className="text-[10px] text-[var(--text-muted)]">Checklist Time</div>
              <div className="font-mono-tabular text-xs font-semibold text-[var(--text-primary)]">
                {formatDurationShort(liveChecklistSeconds)}
              </div>
            </div>
            <div className="rounded-lg bg-[var(--bg-subtle)] px-3 py-2">
              <div className="text-[10px] text-[var(--text-muted)]">Stopwatch Time</div>
              <div className="font-mono-tabular text-xs font-semibold text-[var(--text-primary)]">
                {formatDurationShort(liveStopwatchSeconds)}
              </div>
            </div>
            <div className="rounded-lg bg-[var(--bg-subtle)] px-3 py-2">
              <div className="text-[10px] text-[var(--text-muted)]">Extra Study Time</div>
              <div className="font-mono-tabular text-xs font-semibold text-indigo-500">
                {formatDurationShort(liveExtraSeconds)}
              </div>
            </div>
          </div>

          {exceededTarget && (
            <div className="mt-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-600 dark:text-emerald-400">
              Daily target exceeded ({liveProgressPercent.toFixed(1)}%) — you studied beyond your{" "}
              {formatMinutesAsHours(dayData.daily_target_minutes)} goal today.
            </div>
          )}
        </div>

        {/* Today's Random Revision Topic + Quick Extra Study Card */}
        <div className="flex flex-col justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <div>
            <div className="text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]">
              Daily DSA Revision Topic
            </div>
            <div className="mt-2 text-lg font-semibold text-[var(--text-primary)]">
              {dayData.revision_topic || "—"}
            </div>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Pick any LeetCode problem from this topic in your DSA checklist.
            </p>
          </div>

          <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => onNavigate("dsa")}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-500 hover:text-indigo-400"
              >
                Open DSA Tracker
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
              {dayData.backlog_pending_count > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigate("backlog")}
                  className="inline-flex items-center gap-1 rounded-md bg-amber-500/10 px-2 py-1 text-[11px] font-medium text-amber-600 dark:text-amber-400"
                >
                  <Archive className="h-3 w-3" />
                  {dayData.backlog_pending_count} in Backlog
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Extra Study Entries Logged Today */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Manual Extra Study Entries
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Additional study outside your checklist. Logged separately so it is never double counted.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setEditingExtra(null);
              setExtraModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Extra Study Time
          </button>
        </div>

        {dayData.extra_entries.length === 0 ? (
          <div className="mt-3 rounded-lg border border-dashed border-[var(--border-subtle)] px-4 py-3 text-xs text-[var(--text-muted)]">
            No extra study entries logged for {formatDisplayDate(dayData.date)}. Use &ldquo;+ Add Extra Study Time&rdquo; to record additional hours for today or a previous date.
          </div>
        ) : (
          <div className="mt-3 divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
            {dayData.extra_entries.map((entry) => (
              <div
                key={entry.id}
                className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-xs"
              >
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-indigo-500/10 px-2 py-0.5 text-[11px] font-medium text-indigo-500">
                      {entry.subject_name}
                    </span>
                    <span className="font-mono-tabular font-semibold text-[var(--text-primary)]">
                      {formatMinutesAsHours(entry.duration_minutes)}
                    </span>
                    {entry.description && (
                      <span className="text-[var(--text-primary)]">· {entry.description}</span>
                    )}
                  </div>
                  {entry.notes && (
                    <div className="text-[11px] text-[var(--text-muted)]">{entry.notes}</div>
                  )}
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingExtra(entry);
                      setExtraModalOpen(true);
                    }}
                    className="rounded p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                    title="Edit extra study entry"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteExtraTarget(entry)}
                    className="rounded p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-red-500"
                    title="Delete extra study entry"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Subject Breakdown Cards */}
      <div>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Today&apos;s Subjects
          </h2>
          <span className="text-xs text-[var(--text-muted)]">
            Quick-complete tasks or track live with a stopwatch
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {activeSubjects.map((subj) => {
            const studied = liveSubjectSeconds[subj.key] || 0;
            const targetSec = subj.daily_target_minutes * 60;
            const pct = targetSec > 0 ? Math.min(100, Math.round((studied / targetSec) * 100)) : 0;
            const subjTasks = dayData.tasks.filter((t) => t.subject_key === subj.key);
            const doneTasks = subjTasks.filter((t) => t.status === "completed").length;

            const subjectTimer =
              dayData.timers.find(
                (t) => t.subject_key === subj.key && t.status === "running"
              ) ||
              dayData.timers.find(
                (t) => t.subject_key === subj.key && t.status === "paused"
              ) ||
              dayData.timers.find(
                (t) => t.timer_key === SUBJECT_DEFAULT_TIMER[subj.key]
              );

            const linkedTaskCompleted = subjectTimer?.task_key
              ? dayData.tasks.find((t) => t.task_key === subjectTimer.task_key)?.status ===
                "completed"
              : false;

            const isRunning = subjectTimer?.status === "running";
            const isPaused = subjectTimer?.status === "paused";
            const timerElapsed = subjectTimer ? getLiveTimerSeconds(subjectTimer, nowMs) : 0;

            return (
              <div
                key={subj.key}
                className="flex flex-col justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 transition hover:border-[var(--border-strong)]"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onNavigate(SUBJECT_TO_PAGE[subj.key])}
                      className="text-left group"
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-[var(--text-primary)] group-hover:text-indigo-500 transition">
                          {subj.short_name}
                        </span>
                        {subj.key === "sql" && (
                          <span className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-muted)]">
                            Daily until Jan 8
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-xs text-[var(--text-muted)]">
                        {doneTasks}/{subjTasks.length} tasks · Target{" "}
                        {formatMinutesAsHours(subj.daily_target_minutes)}
                      </div>
                    </button>

                    <div className="text-right font-mono-tabular text-xs font-medium text-[var(--text-secondary)]">
                      {formatDurationShort(studied)}
                    </div>
                  </div>

                  <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        pct >= 100 ? "bg-emerald-500" : "bg-indigo-500"
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>

                {subjectTimer && (
                  <div className="mt-3.5 flex items-center justify-between border-t border-[var(--border-subtle)] pt-3">
                    <span className="font-mono-tabular text-xs font-medium text-[var(--text-secondary)]">
                      {formatHMS(timerElapsed)}
                    </span>

                    {linkedTaskCompleted && !isRunning && !isPaused ? (
                      <span className="text-[11px] font-medium text-emerald-500">
                        Session completed
                      </span>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        {isRunning ? (
                          <button
                            type="button"
                            onClick={() => timerAction(subjectTimer.timer_key, "pause")}
                            className="inline-flex items-center gap-1 rounded-md border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-600 dark:text-amber-400"
                          >
                            <Pause className="h-3 w-3" />
                            Pause
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              timerAction(subjectTimer.timer_key, isPaused ? "resume" : "start")
                            }
                            className="inline-flex items-center gap-1 rounded-md bg-[var(--bg-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                          >
                            <Play className="h-3 w-3" />
                            {isPaused ? "Resume" : "Start"}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => enterFocusMode(subjectTimer.timer_key)}
                          className="rounded-md p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                          title="Focus Mode"
                        >
                          <Maximize2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Today's Checklist + Daily Notes */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 lg:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Today&apos;s Checklist
            </h2>
            <span className="text-xs text-[var(--text-muted)]">
              {dayData.completed_tasks_count} of {dayData.tasks.length} completed
            </span>
          </div>

          <div className="divide-y divide-[var(--border-subtle)]">
            {dayData.tasks.map((task) => {
              const done = task.status === "completed";
              const subjName =
                dayData.subjects.find((s) => s.key === task.subject_key)?.short_name ||
                task.subject_key;
              return (
                <div
                  key={task.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                >
                  <button
                    type="button"
                    onClick={() => requestTaskToggle(task)}
                    className="flex items-center gap-3 text-left"
                  >
                    {done ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                    ) : (
                      <Circle className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                    )}
                    <span
                      className={`text-sm ${
                        done
                          ? "line-through text-[var(--text-muted)]"
                          : "text-[var(--text-primary)]"
                      }`}
                    >
                      {task.title}
                      {task.task_type.startsWith("dsa") && (
                        <span className="ml-1.5 text-xs text-[var(--text-muted)]">
                          — {task.target_minutes}m
                        </span>
                      )}
                    </span>
                  </button>

                  <div className="flex items-center gap-2">
                    {done && task.completion_mode && (
                      <span className="rounded bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                        {task.completion_mode === "stopwatch" ? "Stopwatch" : "Quick"} ·{" "}
                        {formatDurationShort(task.credited_seconds)}
                      </span>
                    )}
                    {done && (
                      <button
                        type="button"
                        onClick={() => requestTaskToggle(task)}
                        className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                        title="Undo completion"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Undo
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onNavigate(SUBJECT_TO_PAGE[task.subject_key])}
                      className="shrink-0 rounded-md bg-[var(--bg-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    >
                      {subjName}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <div>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Daily Log Notes
              </h2>
              {notesSavedAt && (
                <span className="text-[11px] font-medium text-emerald-500">
                  {notesSavedAt}
                </span>
              )}
            </div>
            <textarea
              value={dayNotes}
              onChange={(e) => setDayNotes(e.target.value)}
              rows={6}
              placeholder="Write brief reflections, blockers, or notes for today..."
              className="w-full resize-none rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3 text-xs leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <button
            type="button"
            disabled={notesSaving}
            onClick={handleSaveNotes}
            className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)] disabled:opacity-60"
          >
            <Save className="h-3.5 w-3.5" />
            {notesSaving ? "Saving..." : "Save Day Notes"}
          </button>
        </div>
      </div>

      <ExtraStudyModal
        open={extraModalOpen}
        defaultDate={dayData.today}
        editingEntry={editingExtra}
        onClose={() => {
          setExtraModalOpen(false);
          setEditingExtra(null);
        }}
        onSaved={refreshDay}
      />

      <ConfirmModal
        open={Boolean(deleteExtraTarget)}
        title="Delete Extra Study Entry?"
        variant="danger"
        description={
          deleteExtraTarget
            ? `Delete "${deleteExtraTarget.subject_name} (${formatMinutesAsHours(
                deleteExtraTarget.duration_minutes
              )})" from ${formatDisplayDate(
                deleteExtraTarget.study_date
              )}? This will update that date's and lifetime totals.`
            : ""
        }
        confirmLabel="Delete Entry"
        onConfirm={async () => {
          if (!deleteExtraTarget) return;
          const id = deleteExtraTarget.id;
          setDeleteExtraTarget(null);
          await api.deleteExtraStudy(id);
          await refreshDay();
        }}
        onCancel={() => setDeleteExtraTarget(null)}
      />
    </div>
  );
};
