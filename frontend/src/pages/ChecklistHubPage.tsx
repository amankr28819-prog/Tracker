import React from "react";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Circle,
  ListChecks,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  Square,
} from "lucide-react";
import { useStudy } from "../context/StudyContext";
import type { NavPage } from "../types";
import { formatDurationShort, formatHMS, getLiveTimerSeconds } from "../utils/time";
import { PageHeader } from "../components/ui/Feedback";
import { SubjectIconBadge } from "../components/ui/SubjectMeta";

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
      <PageHeader
        eyebrow="Daily Flow"
        icon={
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-500/20 bg-emerald-500/10 text-emerald-500">
            <ListChecks className="h-5 w-5" />
          </div>
        }
        title="Daily Checklist"
        description="Complete tasks with Quick Completion (credits preset duration) or start each task's Stopwatch to log actual minutes."
        actions={
          <span className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 font-mono-tabular text-xs font-semibold text-[var(--text-primary)]">
            {dayData.completed_tasks_count} / {dayData.tasks.length} completed
          </span>
        }
      />

      {/* Quick Subject Navigation Pills */}
      <div className="flex flex-wrap gap-2">
        {activeSubjects.map((s) => (
          <button
            key={s.key}
            type="button"
            onClick={() => onNavigate(SUBJECT_PAGE_MAP[s.key])}
            className="btn-press inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] shadow-xs hover:border-indigo-500/50"
          >
            <SubjectIconBadge subjectKey={s.key} size="sm" />
            <span>{s.short_name}</span>
            <ArrowRight className="h-3 w-3 text-[var(--text-muted)]" />
          </button>
        ))}
      </div>

      <div className="space-y-4">
        {activeSubjects.map((subj) => {
          const tasks = dayData.tasks.filter((t) => t.subject_key === subj.key);
          if (tasks.length === 0) return null;
          const doneCount = tasks.filter((t) => t.status === "completed").length;

          return (
            <section key={subj.key} className="tracker-card overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]/45 px-5 py-3.5">
                <div className="flex items-center gap-3">
                  <SubjectIconBadge subjectKey={subj.key} size="md" />
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                        {subj.name}
                      </h2>
                      <span className="rounded-md bg-[var(--bg-surface)] px-2 py-0.5 font-mono-tabular text-[11px] font-semibold text-[var(--text-secondary)]">
                        {doneCount}/{tasks.length}
                      </span>
                    </div>
                    {subj.key === "dsa" && dayData.revision_topic && (
                      <div className="mt-0.5 text-xs text-[var(--text-muted)]">
                        Today&apos;s Revision Topic:{" "}
                        <span className="font-medium text-indigo-500">
                          {dayData.revision_topic}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onNavigate(SUBJECT_PAGE_MAP[subj.key])}
                  className="btn-press inline-flex items-center gap-1 text-xs font-semibold text-indigo-500 hover:text-indigo-400"
                >
                  Open {subj.short_name} workspace
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="divide-y divide-[var(--border-subtle)]">
                {tasks.map((task) => {
                  const done = task.status === "completed";
                  const timerKey =
                    task.task_key === "aml_s1"
                      ? "advanced_ml"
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
                      className={`flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 transition ${
                        done ? "bg-emerald-500/[0.02]" : "hover:bg-[var(--bg-subtle)]/35"
                      }`}
                    >
                      <button
                        type="button"
                        disabled={!done && !isIdle}
                        onClick={() => requestTaskToggle(task)}
                        className="flex items-center gap-3 text-left disabled:opacity-50"
                      >
                        {done ? (
                          <CheckCircle2 className="h-4.5 w-4.5 shrink-0 text-emerald-500 animate-check-pop" />
                        ) : (
                          <Circle className="h-4.5 w-4.5 shrink-0 text-[var(--text-muted)]" />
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
                            <span className="font-mono-tabular text-xs text-[var(--text-muted)]">
                              · {task.target_minutes}m
                            </span>
                            {done && task.completion_mode && (
                              <span className="rounded-md bg-emerald-500/12 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                                {task.completion_mode === "stopwatch" ? "Stopwatch" : "Quick"} ·{" "}
                                {formatDurationShort(task.credited_seconds)}
                              </span>
                            )}
                          </div>
                          {task.dsa_details?.question_name && (
                            <div className="mt-0.5 text-[11px] font-medium text-indigo-500">
                              {task.dsa_details.question_name}
                            </div>
                          )}
                        </div>
                      </button>

                      <div className="flex items-center gap-2">
                        {timer && !done && (
                          <div className="flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-1.5">
                            <span className="font-mono-tabular text-xs font-semibold text-[var(--text-primary)] mr-1">
                              {formatHMS(elapsed)}
                            </span>
                            {isIdle && (
                              <button
                                type="button"
                                onClick={() => timerAction(timer.timer_key, "start")}
                                className="btn-press rounded-md bg-indigo-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-indigo-500"
                              >
                                <Play className="inline h-3 w-3 mr-0.5" />
                                Start
                              </button>
                            )}
                            {isRunning && (
                              <button
                                type="button"
                                onClick={() => timerAction(timer.timer_key, "pause")}
                                className="btn-press rounded-md bg-amber-500/15 px-2.5 py-1 text-[11px] font-medium text-amber-600 dark:text-amber-400"
                              >
                                <Pause className="inline h-3 w-3 mr-0.5" />
                                Pause
                              </button>
                            )}
                            {isPaused && (
                              <button
                                type="button"
                                onClick={() => timerAction(timer.timer_key, "resume")}
                                className="btn-press rounded-md bg-indigo-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-indigo-500"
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
                                  className="btn-press rounded-md p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                                  title="Stop & save"
                                >
                                  <Square className="h-3 w-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    timerAction(timer.timer_key, "stop", { completeTask: true })
                                  }
                                  className="btn-press rounded-md bg-emerald-500/15 px-2.5 py-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300"
                                >
                                  <Check className="inline h-3 w-3 mr-0.5" />
                                  Complete
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => enterFocusMode(timer.timer_key)}
                              className="btn-press rounded-md p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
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
                            className="btn-press inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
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
