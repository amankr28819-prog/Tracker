import React, { useEffect } from "react";
import { Check, Minimize2, Pause, Play, Square } from "lucide-react";
import { useStudy } from "../context/StudyContext";
import { formatHMS, getLiveTimerSeconds } from "../utils/time";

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
  const linkedTask = timer.task_key
    ? dayData.tasks.find((t) => t.task_key === timer.task_key)
    : undefined;

  const elapsed = getLiveTimerSeconds(timer, nowMs);
  const targetMinutes = linkedTask
    ? linkedTask.target_minutes
    : subject?.daily_target_minutes || 45;
  const targetSeconds = targetMinutes * 60;
  const pct = targetSeconds > 0 ? Math.min(100, Math.round((elapsed / targetSeconds) * 100)) : 0;

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-between bg-[var(--bg-app)] p-6 md:p-10">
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
          <span className="text-xs font-medium uppercase tracking-widest text-[var(--text-muted)]">
            Focus Mode
          </span>
        </div>

        <button
          type="button"
          onClick={exitFocusMode}
          className="inline-flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
        >
          <Minimize2 className="h-3.5 w-3.5" />
          Exit Focus
        </button>
      </div>

      <div className="mx-auto flex w-full max-w-xl flex-col items-center text-center">
        <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1 text-xs font-medium text-[var(--text-secondary)]">
          {subject?.name || timer.subject_key}
        </span>

        <h1 className="mt-4 text-xl font-semibold text-[var(--text-primary)] md:text-2xl">
          {linkedTask ? linkedTask.title : timer.label}
        </h1>

        <div className="mt-8 font-mono-tabular text-6xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-7xl">
          {formatHMS(elapsed)}
        </div>

        <div className="mt-6 w-full max-w-sm">
          <div className="mb-1.5 flex justify-between text-xs text-[var(--text-muted)]">
            <span>Session Progress</span>
            <span>
              {pct}% of {targetMinutes}m
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
            <div
              className="h-full rounded-full bg-indigo-500 transition-all duration-500"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
          {timer.status === "idle" && (
            <button
              type="button"
              onClick={() => timerAction(timer.timer_key, "start")}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-500"
            >
              <Play className="h-4 w-4" />
              Start Session
            </button>
          )}

          {timer.status === "running" && (
            <button
              type="button"
              onClick={() => timerAction(timer.timer_key, "pause")}
              className="inline-flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-5 py-2.5 text-sm font-medium text-amber-600 transition hover:bg-amber-500/20 dark:text-amber-400"
            >
              <Pause className="h-4 w-4" />
              Pause
            </button>
          )}

          {timer.status === "paused" && (
            <button
              type="button"
              onClick={() => timerAction(timer.timer_key, "resume")}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-500"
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
              className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-5 py-2.5 text-sm font-medium text-emerald-600 transition hover:bg-emerald-500/20 dark:text-emerald-400"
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
        Press <kbd className="rounded border border-[var(--border-subtle)] px-1.5 py-0.5">Esc</kbd>{" "}
        to exit Focus Mode (your timer keeps running).
      </div>
    </div>
  );
};
