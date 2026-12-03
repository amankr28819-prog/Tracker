import React from "react";
import { Check, Lock, Maximize2, Pause, Play, RotateCcw, Square } from "lucide-react";
import { useStudy } from "../context/StudyContext";
import { formatDurationShort, formatHMS, getLiveTimerSeconds } from "../utils/time";

interface TimerWidgetProps {
  timerKey: string;
  targetMinutes?: number;
  todaySubjectSeconds?: number;
  showComplete?: boolean;
  showReset?: boolean;
  compact?: boolean;
  disabledReason?: string;
}

export const TimerWidget: React.FC<TimerWidgetProps> = ({
  timerKey,
  targetMinutes,
  todaySubjectSeconds,
  showComplete = false,
  showReset = true,
  compact = false,
  disabledReason,
}) => {
  const { getTimerByKey, timerAction, nowMs, enterFocusMode } = useStudy();
  const timer = getTimerByKey(timerKey);
  if (!timer) return null;

  const elapsed = getLiveTimerSeconds(timer, nowMs);
  const isRunning = timer.status === "running";
  const isPaused = timer.status === "paused";
  const isIdle = timer.status === "idle";
  const isLocked = Boolean(disabledReason) && isIdle;

  return (
    <div
      className={`rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] ${
        compact ? "p-3.5" : "p-4"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span
              className={`h-2 w-2 rounded-full ${
                isRunning
                  ? "bg-emerald-500 animate-pulse"
                  : isPaused
                    ? "bg-amber-500"
                    : "bg-[var(--border-strong)]"
              }`}
            />
            <span className="text-xs font-medium text-[var(--text-secondary)]">
              {timer.label}
            </span>
            <span className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              {isLocked ? "locked" : timer.status}
            </span>
          </div>

          <div className="mt-1.5 flex flex-wrap items-baseline gap-3">
            <span className="font-mono-tabular text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
              {formatHMS(elapsed)}
            </span>
            {targetMinutes !== undefined && targetMinutes > 0 && (
              <span className="text-xs text-[var(--text-muted)]">
                Preset: {targetMinutes}m
              </span>
            )}
            {todaySubjectSeconds !== undefined && (
              <span className="text-xs text-[var(--text-muted)]">
                Today total: {formatDurationShort(todaySubjectSeconds)}
              </span>
            )}
          </div>
          {isLocked && (
            <div className="mt-1 flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
              <Lock className="h-3 w-3" />
              {disabledReason}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {isIdle && (
            <button
              type="button"
              disabled={isLocked}
              onClick={() => timerAction(timerKey, "start")}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Play className="h-3.5 w-3.5" />
              Start
            </button>
          )}

          {isRunning && (
            <button
              type="button"
              onClick={() => timerAction(timerKey, "pause")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-600 transition hover:bg-amber-500/20 dark:text-amber-400"
            >
              <Pause className="h-3.5 w-3.5" />
              Pause
            </button>
          )}

          {isPaused && (
            <button
              type="button"
              onClick={() => timerAction(timerKey, "resume")}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-indigo-500"
            >
              <Play className="h-3.5 w-3.5" />
              Resume
            </button>
          )}

          {!isIdle && (
            <button
              type="button"
              onClick={() => timerAction(timerKey, "stop")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
              title="Stop and save elapsed time without completing task"
            >
              <Square className="h-3 w-3" />
              Stop
            </button>
          )}

          {showComplete && !isIdle && (
            <button
              type="button"
              onClick={() => timerAction(timerKey, "stop", { completeTask: true })}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-medium text-emerald-600 transition hover:bg-emerald-500/20 dark:text-emerald-400"
              title="Save actual elapsed time and mark task completed"
            >
              <Check className="h-3.5 w-3.5" />
              Complete
            </button>
          )}

          {showReset && !isIdle && (
            <button
              type="button"
              onClick={() => timerAction(timerKey, "reset")}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              title="Reset stopwatch"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>
          )}

          {!isLocked && (
            <button
              type="button"
              onClick={() => enterFocusMode(timerKey)}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              title="Enter Focus Mode"
            >
              <Maximize2 className="h-3 w-3" />
              Focus
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
