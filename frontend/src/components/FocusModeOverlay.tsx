import React, { useEffect } from "react";
import { Check, Minimize2, Pause, Play, Square } from "lucide-react";
import { useStudy } from "../context/StudyContext";
import { formatDurationShort, formatHMS, getLiveTimerSeconds } from "../utils/time";
import { getSubjectMeta, SubjectIconBadge } from "./ui/SubjectMeta";

export const FocusModeOverlay: React.FC = () => {
  const { focusTimerKey, exitFocusMode, getTimerByKey, dayData, timerAction, nowMs } =
    useStudy();

  useEffect(() => {
    if (!focusTimerKey) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") exitFocusMode();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [focusTimerKey, exitFocusMode]);

  if (!focusTimerKey || !dayData) return null;

  const timer = getTimerByKey(focusTimerKey);
  if (!timer) return null;

  const subject = dayData.subjects.find((s) => s.key === timer.subject_key);
  const meta = getSubjectMeta(timer.subject_key);
  const linkedTask = timer.task_key
    ? dayData.tasks.find((t) => t.task_key === timer.task_key)
    : undefined;

  const elapsed = getLiveTimerSeconds(timer, nowMs);
  const targetMinutes = linkedTask
    ? linkedTask.target_minutes
    : subject?.daily_target_minutes || 45;
  const targetSeconds = targetMinutes * 60;
  const pct = targetSeconds > 0 ? Math.min(100, Math.round((elapsed / targetSeconds) * 100)) : 0;

  const r = 104;
  const circumference = 2 * Math.PI * r;
  const strokeDashoffset = circumference - (pct / 100) * circumference;

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-between bg-[var(--bg-app)] p-6 md:p-10 animate-page-enter">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span
            className={`h-2.5 w-2.5 rounded-full ${
              timer.status === "running"
                ? "bg-emerald-500 animate-pulse"
                : timer.status === "paused"
                  ? "bg-amber-500"
                  : "bg-[var(--border-strong)]"
            }`}
          />
          <span className="text-xs font-semibold uppercase tracking-widest text-[var(--text-muted)]">
            Focus Session
          </span>
        </div>

        <button
          type="button"
          onClick={exitFocusMode}
          className="btn-press inline-flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
        >
          <Minimize2 className="h-3.5 w-3.5" />
          Exit Focus
        </button>
      </div>

      <div className="mx-auto flex w-full max-w-xl flex-col items-center text-center">
        <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-1.5 shadow-xs">
          <SubjectIconBadge subjectKey={timer.subject_key} size="sm" />
          <span className="text-xs font-semibold text-[var(--text-primary)]">
            {subject?.name || meta.label}
          </span>
        </div>

        <h1 className="mt-4 font-display text-xl font-semibold text-[var(--text-primary)] sm:text-2xl">
          {linkedTask ? linkedTask.title : timer.label}
        </h1>

        {/* Large Circular Stopwatch Dial */}
        <div className="relative mt-8 flex h-60 w-60 items-center justify-center sm:h-64 sm:w-64">
          <svg className="h-full w-full -rotate-90" viewBox="0 0 240 240" aria-hidden="true">
            <circle
              cx="120"
              cy="120"
              r={r}
              fill="none"
              stroke="var(--border-subtle)"
              strokeWidth="8"
            />
            <circle
              cx="120"
              cy="120"
              r={r}
              fill="none"
              stroke={
                timer.status === "running"
                  ? meta.ringColor
                  : timer.status === "paused"
                    ? "#f59e0b"
                    : "var(--border-strong)"
              }
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              className="transition-all duration-700"
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              {timer.status === "running"
                ? "Recording"
                : timer.status === "paused"
                  ? "Paused"
                  : "Ready"}
            </span>
            <div className="mt-1 font-mono-tabular text-4xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-5xl">
              {formatHMS(elapsed)}
            </div>
            <div className="mt-2 font-mono-tabular text-xs text-[var(--text-secondary)]">
              {pct}% · Target {formatDurationShort(targetSeconds)}
            </div>
          </div>
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          {timer.status === "idle" && (
            <button
              type="button"
              onClick={() => timerAction(timer.timer_key, "start")}
              className="btn-press inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-indigo-500"
            >
              <Play className="h-4 w-4" />
              Start Session
            </button>
          )}

          {timer.status === "running" && (
            <button
              type="button"
              onClick={() => timerAction(timer.timer_key, "pause")}
              className="btn-press inline-flex items-center gap-2 rounded-xl border border-amber-500/35 bg-amber-500/12 px-6 py-3 text-sm font-semibold text-amber-600 hover:bg-amber-500/20 dark:text-amber-400"
            >
              <Pause className="h-4 w-4" />
              Pause
            </button>
          )}

          {timer.status === "paused" && (
            <button
              type="button"
              onClick={() => timerAction(timer.timer_key, "resume")}
              className="btn-press inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-indigo-500"
            >
              <Play className="h-4 w-4" />
              Resume
            </button>
          )}

          {timer.status !== "idle" && (
            <button
              type="button"
              onClick={async () => {
                const canComplete = Boolean(linkedTask) || Boolean(timer.backlog_item_id);
                await timerAction(timer.timer_key, "stop", {
                  completeTask: canComplete,
                });
                exitFocusMode();
              }}
              className="btn-press inline-flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/12 px-6 py-3 text-sm font-semibold text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
            >
              {linkedTask || timer.backlog_item_id ? (
                <Check className="h-4 w-4" />
              ) : (
                <Square className="h-4 w-4" />
              )}
              {linkedTask || timer.backlog_item_id ? "Complete & Save" : "Stop & Save"}
            </button>
          )}
        </div>
      </div>

      <div className="text-center text-xs text-[var(--text-muted)]">
        Press{" "}
        <kbd className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono-tabular">
          Esc
        </kbd>{" "}
        to return — your stopwatch continues running in the cloud.
      </div>
    </div>
  );
};
