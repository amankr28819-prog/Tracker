import React from "react";
import {
  Activity,
  Check,
  Lock,
  Maximize2,
  Pause,
  PauseCircle,
  Play,
  RotateCcw,
  Square,
  Timer as TimerIcon,
} from "lucide-react";
import { useStudy } from "../context/StudyContext";
import { formatDurationShort, formatHMS, getLiveTimerSeconds } from "../utils/time";
import { getSubjectMeta } from "./ui/SubjectMeta";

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

  const meta = getSubjectMeta(timer.subject_key);
  const elapsed = getLiveTimerSeconds(timer, nowMs);
  const isRunning = timer.status === "running";
  const isPaused = timer.status === "paused";
  const isIdle = timer.status === "idle";
  const isLocked = Boolean(disabledReason) && isIdle;

  const targetSec = targetMinutes && targetMinutes > 0 ? targetMinutes * 60 : 0;
  const pct = targetSec > 0 ? Math.min(100, Math.round((elapsed / targetSec) * 100)) : 0;
  const ringR = 17;
  const ringC = 2 * Math.PI * ringR;
  const ringOffset = ringC - (pct / 100) * ringC;

  return (
    <div
      className={`rounded-xl border transition-colors ${
        isRunning
          ? "border-emerald-500/35 bg-emerald-500/[0.04]"
          : isPaused
            ? "border-amber-500/35 bg-amber-500/[0.04]"
            : "border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50"
      } ${compact ? "p-3.5" : "p-4"}`}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3.5">
          {/* Subject-coloured circular progress dial */}
          <div className="relative flex h-12 w-12 shrink-0 items-center justify-center">
            <svg className="h-12 w-12 -rotate-90" viewBox="0 0 42 42" aria-hidden="true">
              <circle
                cx="21"
                cy="21"
                r={ringR}
                fill="none"
                stroke="var(--border-strong)"
                strokeOpacity="0.45"
                strokeWidth="3.2"
              />
              {(isRunning || isPaused || elapsed > 0) && (
                <circle
                  cx="21"
                  cy="21"
                  r={ringR}
                  fill="none"
                  stroke={isPaused ? "#f59e0b" : meta.ringColor}
                  strokeWidth="3.2"
                  strokeLinecap="round"
                  strokeDasharray={ringC}
                  strokeDashoffset={targetSec > 0 ? ringOffset : 0}
                  className="transition-all duration-500"
                />
              )}
            </svg>
            <span className="absolute flex items-center justify-center">
              {isLocked ? (
                <Lock className="h-3.5 w-3.5 text-[var(--text-muted)]" />
              ) : isRunning ? (
                <Activity className="h-3.5 w-3.5 text-emerald-500 animate-pulse" />
              ) : isPaused ? (
                <PauseCircle className="h-3.5 w-3.5 text-amber-500" />
              ) : (
                <TimerIcon className="h-3.5 w-3.5 text-[var(--text-muted)]" />
              )}
            </span>
          </div>

          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                {timer.label}
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                  isLocked
                    ? "bg-[var(--bg-hover)] text-[var(--text-muted)]"
                    : isRunning
                      ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                      : isPaused
                        ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                        : "border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)]"
                }`}
              >
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{
                    backgroundColor: isLocked
                      ? "var(--text-muted)"
                      : isRunning
                        ? "#10b981"
                        : isPaused
                          ? "#f59e0b"
                          : meta.hex,
                  }}
                />
                {isLocked ? "locked" : timer.status}
              </span>
            </div>

            <div className="mt-1 flex flex-wrap items-baseline gap-3">
              <span className="font-mono-tabular text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
                {formatHMS(elapsed)}
              </span>
              {targetMinutes !== undefined && targetMinutes > 0 && (
                <span className="text-xs text-[var(--text-muted)]">
                  Target: {targetMinutes}m{targetSec > 0 && elapsed > 0 ? ` (${pct}%)` : ""}
                </span>
              )}
              {todaySubjectSeconds !== undefined && (
                <span className="text-xs text-[var(--text-muted)]">
                  Today: {formatDurationShort(todaySubjectSeconds)}
                </span>
              )}
            </div>
            {isLocked && (
              <div className="mt-1 flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                <Lock className="h-3 w-3 shrink-0" />
                {disabledReason}
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {isIdle && (
            <button
              type="button"
              disabled={isLocked}
              onClick={() => timerAction(timerKey, "start")}
              title={isLocked ? disabledReason : "Start stopwatch"}
              className="btn-press inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white shadow-xs hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Play className="h-3.5 w-3.5" />
              Start
            </button>
          )}

          {isRunning && (
            <button
              type="button"
              onClick={() => timerAction(timerKey, "pause")}
              title="Pause stopwatch (paused time does not count)"
              className="btn-press inline-flex items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3.5 py-2 text-xs font-medium text-amber-600 hover:bg-amber-500/20 dark:text-amber-400"
            >
              <Pause className="h-3.5 w-3.5" />
              Pause
            </button>
          )}

          {isPaused && (
            <button
              type="button"
              onClick={() => timerAction(timerKey, "resume")}
              title="Resume stopwatch"
              className="btn-press inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white shadow-xs hover:bg-indigo-500"
            >
              <Play className="h-3.5 w-3.5" />
              Resume
            </button>
          )}

          {!isIdle && (
            <button
              type="button"
              onClick={() => timerAction(timerKey, "stop")}
              className="btn-press inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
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
              className="btn-press inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/15 px-3 py-2 text-xs font-medium text-emerald-700 hover:bg-emerald-500/25 dark:text-emerald-300"
              title="Save actual elapsed time and mark session completed"
            >
              <Check className="h-3.5 w-3.5" />
              Complete
            </button>
          )}

          {showReset && !isIdle && (
            <button
              type="button"
              onClick={() => timerAction(timerKey, "reset")}
              className="btn-press inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2 text-xs font-medium text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              title="Reset stopwatch"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={() => enterFocusMode(timerKey)}
            className="btn-press inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2 text-xs text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            title="Open Focus Mode"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
