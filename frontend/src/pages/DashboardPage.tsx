import React, { useEffect, useState } from "react";
import {
  Archive,
  ArrowRight,
  Award,
  BarChart3,
  CalendarClock,
  Check,
  CheckCircle2,
  CheckSquare,
  Circle,
  Clock,
  Edit3,
  Flame,
  ListChecks,
  Maximize2,
  NotebookPen,
  Pause,
  Play,
  Plus,
  PlusCircle,
  RotateCcw,
  Save,
  Sparkles,
  Target,
  Timer,
  Trash2,
} from "lucide-react";
import { api } from "../api";
import { useStudy } from "../context/StudyContext";
import type { ManualStudyEntry, NavPage } from "../types";
import { CoinShowcaseCard } from "../components/CoinShowcaseCard";
import { ExtraStudyModal } from "../components/ExtraStudyModal";
import { ConfirmModal } from "../components/ConfirmModal";
import {
  EmptyEntriesIllustration,
  StudyHeroIllustration,
} from "../components/ui/Illustrations";
import { EmptyState } from "../components/ui/Feedback";
import { getSubjectMeta, SubjectIconBadge } from "../components/ui/SubjectMeta";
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
  sql: "sql_s1",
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
  const radius = 50;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (visualPct / 100) * circumference;

  const semDays = dayData.days_until_sem4;
  const semStarted = semDays !== null && semDays <= 0;
  const exceededTarget = liveProgressPercent > 100;
  const metTarget = liveProgressPercent >= 100;

  const pendingTasks = dayData.tasks.filter((t) => t.status === "pending");
  const completedTasks = dayData.tasks.filter((t) => t.status === "completed");

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <section className="tracker-card overflow-hidden p-5 sm:p-6">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-3 max-w-xl">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[var(--text-muted)]">
              <span className="rounded-md bg-[var(--bg-subtle)] px-2 py-0.5 text-[var(--text-secondary)]">
                {formatWeekday(dayData.date)} · {formatDisplayDate(dayData.date)}
              </span>
              <span>Day {dayData.sql_progress.holiday_day_number} of Break</span>
            </div>

            <div>
              <h1 className="font-display text-2xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-[28px]">
                {greeting}, {settings.user_name}.
              </h1>
              <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                {dayData.motivational_message}
              </p>
            </div>

            {/* Integrated Semester 4 Countdown Strip */}
            {semDays !== null ? (
              <div className="inline-flex w-full max-w-md flex-col gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/70 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CalendarClock className="h-4 w-4 text-indigo-500 shrink-0" />
                    <span className="font-mono-tabular text-xs font-semibold tracking-tight text-[var(--text-primary)]">
                      {semStarted
                        ? "SEMESTER 4 HAS BEGUN"
                        : `${semDays} ${semDays === 1 ? "DAY" : "DAYS"} UNTIL SEMESTER 4`}
                    </span>
                  </div>
                  <span className="font-mono-tabular text-[11px] text-[var(--text-muted)]">
                    {dayData.elapsed_holiday_days}/{dayData.total_holiday_days}d ({dayData.countdown_progress_percent}%)
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-surface)]">
                  <div
                    className="h-full rounded-full bg-indigo-500 transition-all duration-700"
                    style={{ width: `${dayData.countdown_progress_percent}%` }}
                  />
                </div>
              </div>
            ) : (
              <div className="inline-flex items-center gap-3 rounded-xl border border-dashed border-[var(--border-strong)] px-3.5 py-2 text-xs text-[var(--text-secondary)]">
                <span>Semester 4 start date is not set.</span>
                <button
                  type="button"
                  onClick={() => onNavigate("settings")}
                  className="font-medium text-indigo-500 hover:underline"
                >
                  Configure
                </button>
              </div>
            )}
          </div>

          {/* Right Hero Visual: Progress Ring + Illustration + CTA */}
          <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center lg:justify-end">
            <StudyHeroIllustration className="hidden h-24 w-28 text-[var(--text-muted)] xl:block" />

            <div className="flex items-center gap-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 p-4">
              <div className="relative flex h-28 w-28 shrink-0 items-center justify-center">
                <svg className="h-28 w-28 -rotate-90" viewBox="0 0 120 120" aria-hidden="true">
                  <circle
                    cx="60"
                    cy="60"
                    r={radius}
                    fill="none"
                    stroke="var(--border-strong)"
                    strokeOpacity="0.45"
                    strokeWidth="8"
                  />
                  <circle
                    cx="60"
                    cy="60"
                    r={radius}
                    fill="none"
                    stroke={metTarget ? "#10b981" : "#6366f1"}
                    strokeWidth="8"
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={strokeDashoffset}
                    className="transition-all duration-700"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="font-mono-tabular text-lg font-semibold text-[var(--text-primary)]">
                    {liveProgressPercent.toFixed(0)}%
                  </span>
                  <span className="text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                    Today
                  </span>
                </div>
              </div>

              <div className="space-y-2">
                <div>
                  <div className="text-[11px] font-medium text-[var(--text-muted)]">
                    Studied Today
                  </div>
                  <div className="font-mono-tabular text-xl font-semibold text-[var(--text-primary)]">
                    {formatHMS(liveStudiedSeconds)}
                  </div>
                </div>
                <div className="text-xs text-[var(--text-secondary)] space-y-0.5">
                  <div>
                    Goal:{" "}
                    <span className="font-mono-tabular font-semibold text-[var(--text-primary)]">
                      {formatMinutesAsHours(dayData.daily_target_minutes)}
                    </span>
                  </div>
                  <div>
                    {metTarget ? (
                      <span className="font-medium text-emerald-600 dark:text-emerald-400">
                        Daily goal complete
                      </span>
                    ) : (
                      <>
                        Remaining:{" "}
                        <span className="font-mono-tabular font-semibold text-[var(--text-primary)]">
                          {formatDurationShort(liveRemainingSeconds)}
                        </span>
                      </>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEditingExtra(null);
                    setExtraModalOpen(true);
                  }}
                  className="btn-press inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-indigo-500"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Extra Study
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Vitals Strip */}
        <div className="mt-5 grid grid-cols-2 gap-2.5 border-t border-[var(--border-subtle)] pt-4 sm:grid-cols-4">
          <div className="flex items-center gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 px-3.5 py-2.5">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/12 text-amber-500">
              <Flame className="h-4 w-4" />
            </span>
            <div>
              <div className="font-mono-tabular text-sm font-semibold text-[var(--text-primary)]">
                {dayData.streak_days} {dayData.streak_days === 1 ? "day" : "days"}
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">Study Streak</div>
            </div>
          </div>

          <div
            className="flex items-center gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 px-3.5 py-2.5"
            title={dayData.daily_score.formula}
          >
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/12 text-indigo-500">
              <Award className="h-4 w-4" />
            </span>
            <div>
              <div className="font-mono-tabular text-sm font-semibold text-[var(--text-primary)]">
                {dayData.daily_score.today_score} / 100
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">Study Score</div>
            </div>
          </div>

          <div
            className="flex items-center gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 px-3.5 py-2.5"
            title={`${dayData.weekly_consistency.days_meeting_min_this_week}/7 days with ≥${dayData.weekly_consistency.consistency_min_minutes}m`}
          >
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/12 text-emerald-500">
              <Sparkles className="h-4 w-4" />
            </span>
            <div>
              <div className="font-mono-tabular text-sm font-semibold text-[var(--text-primary)]">
                {dayData.weekly_consistency.weekly_consistency_percent}%
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">7-Day Consistency</div>
            </div>
          </div>

          <div className="flex items-center gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 px-3.5 py-2.5">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-sky-500/12 text-sky-500">
              <Clock className="h-4 w-4" />
            </span>
            <div>
              <div className="font-mono-tabular text-sm font-semibold text-[var(--text-primary)]">
                {(liveLifetimeSeconds / 3600).toFixed(1)} hrs
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">
                Since {formatDisplayDate(settings.start_date)}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Coins & Study Rewards */}
      <CoinShowcaseCard
        compact
        totalCoins={dayData.coin_summary.total_coins}
        coinsToday={dayData.coin_summary.coins_today}
        coinsThisWeek={dayData.coin_summary.coins_this_week ?? dayData.coin_summary.coins_today}
        remainingMinutesTowardNext={dayData.coin_summary.remaining_minutes_toward_next}
        minutesPerCoin={60}
        totalEligibleMinutes={dayData.coin_summary.total_eligible_minutes}
        onOpenHistory={() => onNavigate("coins")}
      />

      {/* Progress Breakdown + DSA Revision Focus Card */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="tracker-card p-5 lg:col-span-2 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-indigo-500/20 bg-indigo-500/10 text-indigo-500">
                <BarChart3 className="h-4 w-4" />
              </span>
              <div>
                <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                  Today&apos;s Study Ledger Breakdown
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Checklist presets, stopwatch recordings, and extra entries are summed transparently.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/10 px-2.5 py-1 font-mono-tabular font-semibold text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="h-3 w-3" />
                {dayData.completed_tasks_count} done
              </span>
              <span className="inline-flex items-center gap-1 rounded-md bg-[var(--bg-subtle)] px-2.5 py-1 font-mono-tabular font-semibold text-[var(--text-secondary)]">
                <Clock className="h-3 w-3" />
                {dayData.pending_tasks_count} left
              </span>
              <button
                type="button"
                onClick={() => onNavigate("backlog")}
                className={`btn-press inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-mono-tabular font-semibold ${
                  dayData.backlog_pending_count > 0
                    ? "bg-amber-500/12 text-amber-600 dark:text-amber-400"
                    : "bg-[var(--bg-subtle)] text-[var(--text-muted)]"
                }`}
              >
                <Archive className="h-3 w-3" />
                {dayData.backlog_pending_count} backlog
              </button>
            </div>
          </div>

          <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
            <div
              className={`h-full rounded-full transition-all duration-700 ${
                exceededTarget ? "bg-emerald-500" : "bg-indigo-500"
              }`}
              style={{ width: `${visualPct}%` }}
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 p-3">
              <div className="flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                <Target className="h-3 w-3 text-indigo-500" />
                Daily Target
              </div>
              <div className="mt-1 font-mono-tabular text-sm font-semibold text-[var(--text-primary)]">
                {formatMinutesAsHours(dayData.daily_target_minutes)}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 p-3">
              <div className="flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                <CheckSquare className="h-3 w-3 text-emerald-500" />
                Checklist
              </div>
              <div className="mt-1 font-mono-tabular text-sm font-semibold text-[var(--text-primary)]">
                {formatDurationShort(liveChecklistSeconds)}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 p-3">
              <div className="flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                <Timer className="h-3 w-3 text-amber-500" />
                Stopwatch
              </div>
              <div className="mt-1 font-mono-tabular text-sm font-semibold text-[var(--text-primary)]">
                {formatDurationShort(liveStopwatchSeconds)}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 p-3">
              <div className="flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                <PlusCircle className="h-3 w-3 text-sky-500" />
                Extra Study
              </div>
              <div className="mt-1 font-mono-tabular text-sm font-semibold text-sky-500">
                {formatDurationShort(liveExtraSeconds)}
              </div>
            </div>
          </div>

          {exceededTarget && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              Target exceeded ({liveProgressPercent.toFixed(1)}%) — you studied beyond your{" "}
              {formatMinutesAsHours(dayData.daily_target_minutes)} goal today.
            </div>
          )}
        </div>

        {/* Daily DSA Revision Topic Card */}
        <div className="tracker-card flex flex-col justify-between gap-4 p-5">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                DSA Revision Topic
              </span>
              <SubjectIconBadge subjectKey="dsa" size="sm" />
            </div>
            <div className="font-display text-xl font-semibold text-[var(--text-primary)]">
              {dayData.revision_topic || "—"}
            </div>
            <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
              Choose any LeetCode problem from this topic in your DSA checklist when you are ready.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
            <button
              type="button"
              onClick={() => onNavigate("dsa")}
              className="btn-press inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-500 hover:text-indigo-400"
            >
              Open DSA Tracker
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
            {dayData.backlog_pending_count > 0 && (
              <button
                type="button"
                onClick={() => onNavigate("backlog")}
                className="btn-press inline-flex items-center gap-1 rounded-lg bg-amber-500/12 px-2.5 py-1 text-[11px] font-semibold text-amber-600 dark:text-amber-400"
              >
                <Archive className="h-3 w-3" />
                {dayData.backlog_pending_count} in Backlog
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Subject-Wise Visual Cards */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
              Subjects
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Open a subject to inspect tasks or control its live stopwatch directly.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
          {activeSubjects.map((subj) => {
            const meta = getSubjectMeta(subj.key);
            const studied = liveSubjectSeconds[subj.key] || 0;
            const targetSec = subj.daily_target_minutes * 60;
            const remainingSec = Math.max(0, targetSec - studied);
            const pct = targetSec > 0 ? Math.min(100, Math.round((studied / targetSec) * 100)) : 0;
            const subjTasks = dayData.tasks.filter((t) => t.subject_key === subj.key);
            const doneTasks = subjTasks.filter((t) => t.status === "completed").length;

            const pendingSubjTask = subjTasks.find((t) => t.status === "pending");
            const preferredTimerKey =
              subj.key === "sql" || subj.key === "deep_learning"
                ? pendingSubjTask?.task_key || SUBJECT_DEFAULT_TIMER[subj.key]
                : SUBJECT_DEFAULT_TIMER[subj.key];

            const subjectTimer =
              dayData.timers.find((t) => t.subject_key === subj.key && t.status === "running") ||
              dayData.timers.find((t) => t.subject_key === subj.key && t.status === "paused") ||
              dayData.timers.find((t) => t.timer_key === preferredTimerKey);

            const linkedTaskCompleted = subjectTimer?.task_key
              ? dayData.tasks.find((t) => t.task_key === subjectTimer.task_key)?.status ===
                "completed"
              : false;

            const isRunning = subjectTimer?.status === "running";
            const isPaused = subjectTimer?.status === "paused";
            const timerElapsed = subjectTimer ? getLiveTimerSeconds(subjectTimer, nowMs) : 0;
            const completedSubject = pct >= 100;

            return (
              <div
                key={subj.key}
                className="tracker-card-interactive flex flex-col justify-between p-4.5"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => onNavigate(SUBJECT_TO_PAGE[subj.key])}
                      className="flex items-start gap-3 text-left group min-w-0"
                    >
                      <SubjectIconBadge subjectKey={subj.key} size="md" />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-display text-sm font-semibold text-[var(--text-primary)] group-hover:text-indigo-500 transition">
                            {subj.short_name}
                          </span>
                          {subj.key === "sql" && (
                            <span className="rounded bg-emerald-500/12 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-400">
                              2 × 45m · Until Jan 8
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 text-xs text-[var(--text-muted)]">
                          {doneTasks}/{subjTasks.length} tasks · Target{" "}
                          {formatMinutesAsHours(subj.daily_target_minutes)}
                        </div>
                      </div>
                    </button>

                    <div className="text-right shrink-0">
                      <span
                        className={`inline-block rounded-md px-2 py-0.5 font-mono-tabular text-[11px] font-semibold ${
                          completedSubject
                            ? "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
                            : "bg-[var(--bg-subtle)] text-[var(--text-secondary)]"
                        }`}
                      >
                        {pct}%
                      </span>
                    </div>
                  </div>

                  {/* Studied vs Remaining Bar */}
                  <div className="mt-3.5 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                      <span>
                        Completed:{" "}
                        <strong className="font-mono-tabular text-[var(--text-primary)]">
                          {formatDurationShort(studied)}
                        </strong>
                      </span>
                      <span>
                        {completedSubject ? (
                          <span className="font-medium text-emerald-500">Target reached</span>
                        ) : (
                          <>
                            Left:{" "}
                            <strong className="font-mono-tabular text-[var(--text-secondary)]">
                              {formatDurationShort(remainingSec)}
                            </strong>
                          </>
                        )}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          completedSubject ? "bg-emerald-500" : meta.barClass
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  {(subj.key === "sql" || subj.key === "deep_learning") && subjTasks.length > 1 && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {subjTasks.map((st, idx) => {
                        const sDone = st.status === "completed";
                        return (
                          <button
                            key={st.id}
                            type="button"
                            onClick={() => onNavigate(SUBJECT_TO_PAGE[subj.key])}
                            title={`S${idx + 1}: ${st.title} (${sDone ? "Completed" : "Pending"})`}
                            className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-medium ${
                              sDone
                                ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                                : "border-[var(--border-subtle)] bg-[var(--bg-subtle)]/70 text-[var(--text-secondary)]"
                            }`}
                          >
                            {sDone ? (
                              <CheckCircle2 className="h-2.5 w-2.5" />
                            ) : (
                              <Clock className="h-2.5 w-2.5" />
                            )}
                            S{idx + 1} · {st.target_minutes}m
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {subjectTimer && (
                  <div className="mt-3.5 flex items-center justify-between border-t border-[var(--border-subtle)] pt-3">
                    <div className="flex items-center gap-2">
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          isRunning
                            ? "bg-emerald-500 animate-pulse"
                            : isPaused
                              ? "bg-amber-500"
                              : "bg-[var(--border-strong)]"
                        }`}
                      />
                      <span className="font-mono-tabular text-xs font-semibold text-[var(--text-secondary)]">
                        {formatHMS(timerElapsed)}
                      </span>
                    </div>

                    {linkedTaskCompleted && !isRunning && !isPaused ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                        <Check className="h-3 w-3" />
                        Session done
                      </span>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        {isRunning ? (
                          <button
                            type="button"
                            onClick={() => timerAction(subjectTimer.timer_key, "pause")}
                            className="btn-press inline-flex items-center gap-1 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-600 dark:text-amber-400"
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
                            className="btn-press inline-flex items-center gap-1 rounded-lg bg-[var(--bg-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                          >
                            <Play className="h-3 w-3" />
                            {isPaused ? "Resume" : "Start"}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => enterFocusMode(subjectTimer.timer_key)}
                          className="btn-press rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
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
      </section>

      {/* Extra Study Entries Logged Today */}
      <section className="tracker-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-sky-500/20 bg-sky-500/10 text-sky-500">
              <PlusCircle className="h-4 w-4" />
            </span>
            <div>
              <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                Manual Extra Study
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Additional study logged outside your daily checklist (never double counted).
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setEditingExtra(null);
              setExtraModalOpen(true);
            }}
            className="btn-press inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Extra Study
          </button>
        </div>

        {dayData.extra_entries.length === 0 ? (
          <EmptyState
            illustration={<EmptyEntriesIllustration className="h-16 w-20" />}
            title="No extra study logged today"
            description={`Use "+ Add Extra Study" to record extra problem solving or reading for ${formatDisplayDate(
              dayData.date
            )} or any past date.`}
          />
        ) : (
          <div className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
            {dayData.extra_entries.map((entry) => (
              <div
                key={entry.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs"
              >
                <div className="flex items-start gap-2.5">
                  <SubjectIconBadge subjectKey={entry.subject_key} size="sm" />
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-[var(--text-primary)]">
                        {entry.subject_name}
                      </span>
                      <span className="font-mono-tabular rounded bg-indigo-500/10 px-2 py-0.5 text-[11px] font-semibold text-indigo-500">
                        +{formatMinutesAsHours(entry.duration_minutes)}
                      </span>
                      {entry.description && (
                        <span className="text-[var(--text-secondary)]">· {entry.description}</span>
                      )}
                    </div>
                    {entry.notes && (
                      <div className="text-[11px] text-[var(--text-muted)]">{entry.notes}</div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingExtra(entry);
                      setExtraModalOpen(true);
                    }}
                    className="btn-press rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                    title="Edit extra study entry"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteExtraTarget(entry)}
                    className="btn-press rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-red-500/10 hover:text-red-500"
                    title="Delete extra study entry"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Today's Checklist + Daily Notes */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="tracker-card p-5 lg:col-span-2 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-500/20 bg-emerald-500/10 text-emerald-500">
                <ListChecks className="h-4 w-4" />
              </span>
              <div>
                <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                  Today&apos;s Checklist
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  {pendingTasks.length === 0
                    ? "Every task for today is completed — great consistency."
                    : `${pendingTasks.length} remaining · ${completedTasks.length} completed`}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("checklist")}
              className="btn-press inline-flex items-center gap-1 text-xs font-medium text-indigo-500 hover:underline"
            >
              Detailed Checklist
              <ArrowRight className="h-3 w-3" />
            </button>
          </div>

          <div className="space-y-3">
            {/* Pending tasks */}
            {pendingTasks.length > 0 && (
              <div className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/35">
                {pendingTasks.map((task) => {
                  const subjName =
                    dayData.subjects.find((s) => s.key === task.subject_key)?.short_name ||
                    task.subject_key;
                  return (
                    <div
                      key={task.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 transition hover:bg-[var(--bg-subtle)]/65"
                    >
                      <button
                        type="button"
                        onClick={() => requestTaskToggle(task)}
                        className="flex items-center gap-3 text-left group min-w-0"
                      >
                        <Circle className="h-4.5 w-4.5 shrink-0 text-[var(--text-muted)] transition group-hover:text-indigo-500" />
                        <div className="min-w-0">
                          <span className="text-sm font-medium text-[var(--text-primary)]">
                            {task.title}
                          </span>
                          <span className="ml-2 font-mono-tabular text-xs text-[var(--text-muted)]">
                            {task.target_minutes}m
                          </span>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => onNavigate(SUBJECT_TO_PAGE[task.subject_key])}
                        className="btn-press shrink-0 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      >
                        {subjName}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Completed tasks */}
            {completedTasks.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Completed ({completedTasks.length})
                </div>
                <div className="divide-y divide-[var(--border-subtle)] rounded-xl border border-emerald-500/20 bg-emerald-500/[0.03]">
                  {completedTasks.map((task) => {
                    const subjName =
                      dayData.subjects.find((s) => s.key === task.subject_key)?.short_name ||
                      task.subject_key;
                    return (
                      <div
                        key={task.id}
                        className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5"
                      >
                        <button
                          type="button"
                          onClick={() => requestTaskToggle(task)}
                          className="flex items-center gap-3 text-left min-w-0"
                        >
                          <CheckCircle2 className="h-4.5 w-4.5 shrink-0 text-emerald-500 animate-check-pop" />
                          <span className="text-sm line-through text-[var(--text-muted)]">
                            {task.title}
                          </span>
                        </button>

                        <div className="flex items-center gap-2">
                          {task.completion_mode && (
                            <span className="rounded-md bg-emerald-500/12 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                              {task.completion_mode === "stopwatch" ? "Stopwatch" : "Quick"} ·{" "}
                              {formatDurationShort(task.credited_seconds)}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => requestTaskToggle(task)}
                            className="btn-press inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                            title="Undo completion"
                          >
                            <RotateCcw className="h-3 w-3" />
                            Undo
                          </button>
                          <button
                            type="button"
                            onClick={() => onNavigate(SUBJECT_TO_PAGE[task.subject_key])}
                            className="btn-press shrink-0 rounded-md bg-[var(--bg-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                          >
                            {subjName}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Quick Daily Log Notes */}
        <div className="tracker-card flex flex-col justify-between p-5">
          <div>
            <div className="mb-2.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-violet-500/20 bg-violet-500/10 text-violet-500">
                  <NotebookPen className="h-3.5 w-3.5" />
                </span>
                <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                  Daily Log Notes
                </h2>
              </div>
              {notesSavedAt && (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-500">
                  <Check className="h-3 w-3" />
                  {notesSavedAt}
                </span>
              )}
            </div>
            <textarea
              value={dayNotes}
              onChange={(e) => setDayNotes(e.target.value)}
              rows={7}
              placeholder="Write brief reflections, blockers, or reminders for today..."
              className="w-full resize-none rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/70 p-3.5 text-xs leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <button
            type="button"
            disabled={notesSaving}
            onClick={handleSaveNotes}
            className="btn-press mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-60"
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
              )}? This updates that date's and lifetime totals.`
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
