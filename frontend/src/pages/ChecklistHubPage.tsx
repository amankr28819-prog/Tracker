import React from "react";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Circle,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  Square,
} from "lucide-react";
import { useStudy } from "../context/StudyContext";
import type { NavPage } from "../types";
import { formatDurationShort, formatHMS, getLiveTimerSeconds } from "../utils/time";

interface ChecklistHubPageProps {
  onNavigate: (page: NavPage) => void;
}

const SUBJECT_PAGE_MAP: Record<string, NavPage> = {
  dsa: "dsa",
  deep_learning: "deep_learning",
  advanced_ml: "advanced_ml",
  sql: "sql",
  english: "english",
};

export const ChecklistHubPage: React.FC<ChecklistHubPageProps> = ({ onNavigate }) => {
  const {
    dayData,
    nowMs,
    requestTaskToggle,
    getTimerByKey,
    timerAction,
    enterFocusMode,
  } = useStudy();

  if (!dayData) return null;

  const activeSubjects = dayData.subjects.filter((s) => {
    if (!s.enabled) return false;
    if (s.key === "sql" && !dayData.sql_progress.active_for_date) return false;
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
        <div>
          <h1 className="text-xl font-semibold text-[var(--text-primary)]">
            Daily Checklist
          </h1>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Use Quick Completion (credits preset duration) or each task&apos;s Stopwatch (records actual elapsed time).
          </p>
        </div>
        <div className="text-xs font-medium text-[var(--text-secondary)]">
          {dayData.completed_tasks_count} / {dayData.tasks.length} completed today
        </div>
      </div>

      {/* Quick Subject Navigation Pills */}
      <div className="flex flex-wrap gap-2">
        {activeSubjects.map((s) => (
          <button
            key={s.key}
            type="button"
            onClick={() => onNavigate(SUBJECT_PAGE_MAP[s.key])}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-indigo-500"
          >
            {s.short_name}
            <ArrowRight className="h-3 w-3 text-[var(--text-muted)]" />
          </button>
        ))}
      </div>

      <div className="space-y-4">
        {activeSubjects.map((subj) => {
          const tasks = dayData.tasks.filter((t) => t.subject_key === subj.key);
          if (tasks.length === 0) return null;

          return (
            <section
              key={subj.key}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
            >
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40 px-4 py-3">
                <div>
                  <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                    {subj.name}
                  </h2>
                  {subj.key === "dsa" && dayData.revision_topic && (
                    <div className="text-[11px] text-[var(--text-muted)]">
                      Today&apos;s Random Revision Topic:{" "}
                      <span className="font-medium text-indigo-500">
                        {dayData.revision_topic}
                      </span>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => onNavigate(SUBJECT_PAGE_MAP[subj.key])}
                  className="inline-flex items-center gap-1 text-xs font-medium text-indigo-500 hover:underline"
                >
                  Open {subj.short_name} details
                  <ArrowRight className="h-3 w-3" />
                </button>
              </div>

              <div className="divide-y divide-[var(--border-subtle)]">
                {tasks.map((task) => {
                  const done = task.status === "completed";
                  const timerKey =
                    task.task_key === "aml_s1"
                      ? "advanced_ml"
                      : task.task_key === "sql_s1"
                        ? "sql"
                        : task.task_key === "eng_s1"
                          ? "english"
                          : task.task_key;
                  const timer = getTimerByKey(timerKey);
                  const elapsed = timer ? getLiveTimerSeconds(timer, nowMs) : 0;
                  const isRunning = timer?.status === "running";
                  const isPaused = timer?.status === "paused";
                  const isIdle = !timer || timer.status === "idle";

                  return (
                    <div
                      key={task.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                    >
                      <button
                        type="button"
                        disabled={!done && !isIdle}
                        onClick={() => requestTaskToggle(task)}
                        className="flex items-center gap-3 text-left disabled:opacity-50"
                      >
                        {done ? (
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                        ) : (
                          <Circle className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                        )}
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`text-sm font-medium ${
                                done
                                  ? "line-through text-[var(--text-muted)]"
                                  : "text-[var(--text-primary)]"
                              }`}
                            >
                              {task.title}
                            </span>
                            <span className="text-xs text-[var(--text-muted)]">
                              — {task.target_minutes} min
                            </span>
                            {done && task.completion_mode && (
                              <span className="rounded bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                                {task.completion_mode === "stopwatch" ? "Stopwatch" : "Quick"} ·{" "}
                                {formatDurationShort(task.credited_seconds)}
                              </span>
                            )}
                          </div>
                          {task.dsa_details?.question_name && (
                            <div className="text-[11px] text-indigo-500">
                              {task.dsa_details.question_name}
                            </div>
                          )}
                        </div>
                      </button>

                      <div className="flex items-center gap-2">
                        {timer && !done && (
                          <div className="flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2 py-1">
                            <span className="font-mono-tabular text-xs font-medium text-[var(--text-primary)] mr-1">
                              {formatHMS(elapsed)}
                            </span>
                            {isIdle && (
                              <button
                                type="button"
                                onClick={() => timerAction(timer.timer_key, "start")}
                                className="rounded bg-indigo-600 px-2 py-0.5 text-[11px] font-medium text-white hover:bg-indigo-500"
                              >
                                <Play className="inline h-3 w-3 mr-0.5" />
                                Start
                              </button>
                            )}
                            {isRunning && (
                              <button
                                type="button"
                                onClick={() => timerAction(timer.timer_key, "pause")}
                                className="rounded bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-600 dark:text-amber-400"
                              >
                                <Pause className="inline h-3 w-3 mr-0.5" />
                                Pause
                              </button>
                            )}
                            {isPaused && (
                              <button
                                type="button"
                                onClick={() => timerAction(timer.timer_key, "resume")}
                                className="rounded bg-indigo-600 px-2 py-0.5 text-[11px] font-medium text-white hover:bg-indigo-500"
                              >
                                <Play className="inline h-3 w-3 mr-0.5" />
                                Resume
                              </button>
                            )}
                            {!isIdle && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => timerAction(timer.timer_key, "stop")}
                                  className="rounded px-1.5 py-0.5 text-[11px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                                  title="Stop & save"
                                >
                                  <Square className="h-3 w-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    timerAction(timer.timer_key, "stop", { completeTask: true })
                                  }
                                  className="rounded bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400"
                                >
                                  <Check className="inline h-3 w-3 mr-0.5" />
                                  Complete
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => enterFocusMode(timer.timer_key)}
                              className="rounded p-0.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
                              title="Focus Mode"
                            >
                              <Maximize2 className="h-3 w-3" />
                            </button>
                          </div>
                        )}

                        {done && (
                          <button
                            type="button"
                            onClick={() => requestTaskToggle(task)}
                            className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                          >
                            <RotateCcw className="h-3 w-3" />
                            Undo
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
};
