import React, { useEffect, useState } from "react";
import { CheckCircle2, Circle, RotateCcw, Save } from "lucide-react";
import { useStudy } from "../context/StudyContext";
import { TimerWidget } from "./TimerWidget";
import type { DailyTask } from "../types";
import { formatDurationShort } from "../utils/time";

interface SessionChecklistCardProps {
  task: DailyTask;
  timerKey: string;
  completeLabel?: string;
}

export const SessionChecklistCard: React.FC<SessionChecklistCardProps> = ({
  task,
  timerKey,
  completeLabel = "Quick Complete",
}) => {
  const { requestTaskToggle, updateTask, getTimerByKey } = useStudy();
  const [notes, setNotes] = useState(task.notes || "");
  const [saved, setSaved] = useState(false);
  const done = task.status === "completed";
  const timer = getTimerByKey(timerKey);
  const timerActive = timer && timer.status !== "idle";

  useEffect(() => {
    setNotes(task.notes || "");
  }, [task.id, task.notes]);

  const handleSaveNotes = async () => {
    await updateTask(task.id, { notes });
    setSaved(true);
    setTimeout(() => setSaved(false), 1500);
  };

  return (
    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => requestTaskToggle(task)}
          className="flex items-center gap-3 text-left"
        >
          {done ? (
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-500" />
          ) : (
            <Circle className="h-5 w-5 shrink-0 text-[var(--text-muted)]" />
          )}
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`text-sm font-semibold ${
                  done
                    ? "line-through text-[var(--text-muted)]"
                    : "text-[var(--text-primary)]"
                }`}
              >
                {task.title}
              </span>
              {done && task.completion_mode && (
                <span className="rounded bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                  {task.completion_mode === "stopwatch" ? "Stopwatch" : "Quick Completion"} ·{" "}
                  {formatDurationShort(task.credited_seconds)}
                </span>
              )}
            </div>
            <div className="text-xs text-[var(--text-muted)]">
              Mode A: Quick Complete ({task.target_minutes}m) · Mode B: Live Stopwatch below
            </div>
          </div>
        </button>

        {done ? (
          <button
            type="button"
            onClick={() => requestTaskToggle(task)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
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
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)] disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {completeLabel} (+{task.target_minutes}m)
          </button>
        )}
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
              }. Undo completion first to run stopwatch.`
            : undefined
        }
      />

      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <label className="text-[11px] font-medium text-[var(--text-muted)]">
            Session Notes (optional)
          </label>
          {saved && (
            <span className="text-[11px] font-medium text-emerald-500">Saved</span>
          )}
        </div>
        <div className="flex gap-2">
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            onBlur={handleSaveNotes}
            placeholder="What did you cover in this session?"
            className="flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-indigo-500 focus:outline-none"
          />
          <button
            type="button"
            onClick={handleSaveNotes}
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <Save className="h-3.5 w-3.5" />
            Save
          </button>
        </div>
      </div>
    </div>
  );
};
