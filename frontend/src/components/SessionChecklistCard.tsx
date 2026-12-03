import React, { useEffect, useState } from "react";
import {
  Check,
  CheckCircle2,
  Circle,
  Clock,
  NotebookPen,
  RotateCcw,
  Save,
} from "lucide-react";
import { useStudy } from "../context/StudyContext";
import { TimerWidget } from "./TimerWidget";
import type { DailyTask } from "../types";
import { formatDurationShort, getLiveTimerSeconds } from "../utils/time";
import { SubjectIconBadge, getSubjectMeta } from "./ui/SubjectMeta";

interface SessionChecklistCardProps {
  task: DailyTask;
  timerKey: string;
  completeLabel?: string;
  sessionBadge?: string;
}

export const SessionChecklistCard: React.FC<SessionChecklistCardProps> = ({
  task,
  timerKey,
  completeLabel = "Quick Complete",
  sessionBadge,
}) => {
  const { requestTaskToggle, updateTask, getTimerByKey, nowMs } = useStudy();
  const [notes, setNotes] = useState(task.notes || "");
  const [saved, setSaved] = useState(false);
  const done = task.status === "completed";
  const timer = getTimerByKey(timerKey);
  const timerActive = timer && timer.status !== "idle";
  const meta = getSubjectMeta(task.subject_key);

  const liveElapsed = timer ? getLiveTimerSeconds(timer, nowMs) : 0;
  const sessionSec = done ? task.credited_seconds : liveElapsed;
  const targetSec = Math.max(1, task.target_minutes * 60);
  const sessionPct = done
    ? 100
    : Math.min(100, Math.round((sessionSec / targetSec) * 100));

  useEffect(() => {
    setNotes(task.notes || "");
  }, [task.id, task.notes]);

  const handleSaveNotes = async () => {
    await updateTask(task.id, { notes });
    setSaved(true);
    setTimeout(() => setSaved(false), 1600);
  };

  return (
    <div
      className={`tracker-card p-5 space-y-4 transition-colors ${
        done ? "border-emerald-500/30 bg-emerald-500/[0.025]" : ""
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <button
          type="button"
          onClick={() => requestTaskToggle(task)}
          disabled={!done && Boolean(timerActive)}
          className="group flex items-start gap-3 text-left disabled:cursor-not-allowed disabled:opacity-60"
          title={
            done
              ? "Click to undo completion"
              : timerActive
                ? "Stopwatch active — use stopwatch Complete button"
                : `Quick Complete (+${task.target_minutes}m)`
          }
        >
          <span className="mt-0.5 shrink-0">
            {done ? (
              <CheckCircle2 className="h-5 w-5 text-emerald-500 animate-check-pop" />
            ) : (
              <Circle className="h-5 w-5 text-[var(--text-muted)] transition group-hover:text-indigo-500" />
            )}
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <SubjectIconBadge subjectKey={task.subject_key} size="sm" />
              <span
                className={`font-display text-sm font-semibold ${
                  done
                    ? "line-through text-[var(--text-muted)]"
                    : "text-[var(--text-primary)]"
                }`}
              >
                {task.title}
              </span>
              {sessionBadge && (
                <span
                  className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${meta.badgeBg} ${meta.badgeText} ${meta.badgeBorder}`}
                >
                  {sessionBadge}
                </span>
              )}
              {done && task.completion_mode ? (
                <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/12 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                  <Check className="h-3 w-3" />
                  {task.completion_mode === "stopwatch" ? "Stopwatch" : "Quick"} ·{" "}
                  {formatDurationShort(task.credited_seconds)}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-md bg-[var(--bg-subtle)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                  <Clock className="h-3 w-3" />
                  Pending · {task.target_minutes}m
                </span>
              )}
            </div>
            <div className="mt-1 text-xs text-[var(--text-muted)]">
              Quick Complete (+{task.target_minutes}m preset) or track actual minutes below
            </div>
          </div>
        </button>

        {done ? (
          <button
            type="button"
            onClick={() => requestTaskToggle(task)}
            title="Undo session completion"
            className="btn-press inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Undo
          </button>
        ) : (
          <button
            type="button"
            disabled={Boolean(timerActive)}
            onClick={() => requestTaskToggle(task)}
            title={
              timerActive
                ? "Stopwatch is active — click Complete on the stopwatch to record actual time"
                : `Mark completed and credit ${task.target_minutes} minutes`
            }
            className="btn-press inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:border-emerald-500/40 hover:bg-emerald-500/10 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Check className="h-3.5 w-3.5 text-emerald-500" />
            {completeLabel} (+{task.target_minutes}m)
          </button>
        )}
      </div>

      {/* Individual Session Progress Bar */}
      <div className="space-y-1">
        <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
          <span>Session Progress</span>
          <span className="font-mono-tabular font-semibold text-[var(--text-secondary)]">
            {formatDurationShort(sessionSec)} / {task.target_minutes}m ({sessionPct}%)
          </span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              done ? "bg-emerald-500" : meta.barClass
            }`}
            style={{ width: `${sessionPct}%` }}
          />
        </div>
      </div>

      <TimerWidget
        timerKey={timerKey}
        targetMinutes={task.target_minutes}
        showComplete
        compact
        disabledReason={
          done
            ? `Completed via ${
                task.completion_mode === "stopwatch" ? "Stopwatch" : "Quick Completion"
              }. Undo completion first to use stopwatch.`
            : undefined
        }
      />

      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-muted)]">
            <NotebookPen className="h-3 w-3" />
            Session Notes
          </label>
          {saved && (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-500">
              <Check className="h-3 w-3" />
              Saved
            </span>
          )}
        </div>
        <div className="flex gap-2">
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            onBlur={handleSaveNotes}
            placeholder="What did you cover in this session?"
            className="flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-indigo-500 focus:outline-none"
          />
          <button
            type="button"
            onClick={handleSaveNotes}
            title="Save session notes"
            className="btn-press inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <Save className="h-3.5 w-3.5" />
            Save
          </button>
        </div>
      </div>
    </div>
  );
};
