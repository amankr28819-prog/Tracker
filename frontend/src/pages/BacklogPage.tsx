import React, { useEffect, useState } from "react";
import {
  Archive,
  Check,
  Clock,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Square,
} from "lucide-react";
import { api } from "../api";
import { ConfirmModal } from "../components/ConfirmModal";
import { EmptyState, PageHeader, PageSkeleton } from "../components/ui/Feedback";
import { EmptyBacklogIllustration } from "../components/ui/Illustrations";
import { useStudy } from "../context/StudyContext";
import type { BacklogItem } from "../types";
import { formatDisplayDate, formatDurationShort, formatHMS, getLiveTimerSeconds } from "../utils/time";

type FilterStatus = "pending" | "completed" | "skipped" | "all";
type AgeFilter = "all" | "today" | "1-3" | "4-7" | "gt7";

const AGE_FILTERS: Array<{ value: AgeFilter; label: string }> = [
  { value: "all", label: "All Ages" },
  { value: "today", label: "Today" },
  { value: "1-3", label: "1–3 days" },
  { value: "4-7", label: "4–7 days" },
  { value: "gt7", label: "> 7 days" },
];

export const BacklogPage: React.FC = () => {
  const { refreshDay, getTimerByKey, timerAction, nowMs, enterFocusMode } = useStudy();
  const [filter, setFilter] = useState<FilterStatus>("pending");
  const [ageFilter, setAgeFilter] = useState<AgeFilter>("all");
  const [items, setItems] = useState<BacklogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [skipTarget, setSkipTarget] = useState<BacklogItem | null>(null);
  const [undoTarget, setUndoTarget] = useState<BacklogItem | null>(null);

  const loadBacklog = async (statusFilter: FilterStatus = filter, age: AgeFilter = ageFilter) => {
    setLoading(true);
    try {
      const res = await api.getBacklog(statusFilter, age);
      setItems(res.items);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBacklog(filter, ageFilter);
  }, [filter, ageFilter]);

  const handleAction = async (id: number, action: "complete" | "skip" | "reopen") => {
    await api.resolveBacklog(id, action);
    await Promise.all([loadBacklog(filter, ageFilter), refreshDay()]);
  };

  const handleBacklogTimer = async (
    itemId: number,
    action: "start" | "pause" | "resume" | "stop" | "reset",
    completeTask = false
  ) => {
    await timerAction(`backlog_${itemId}`, action, { completeTask });
    await loadBacklog(filter, ageFilter);
  };

  const grouped = items.reduce<Record<string, BacklogItem[]>>((acc, item) => {
    (acc[item.origin_date] = acc[item.origin_date] || []).push(item);
    return acc;
  }, {});
  const dates = Object.keys(grouped).sort((a, b) => a.localeCompare(b));

  const getAgeBadgeClass = (ageDays: number) => {
    if (ageDays > 7) return "bg-rose-500/10 text-rose-500 border-rose-500/25";
    if (ageDays >= 4) return "bg-amber-500/10 text-amber-500 border-amber-500/25";
    return "bg-[var(--bg-subtle)] text-[var(--text-secondary)] border-[var(--border-subtle)]";
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Carry Forward Queue"
        icon={
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-500/20 bg-amber-500/10 text-amber-500">
            <Archive className="h-5 w-5" />
          </div>
        }
        title="Backlog"
        description="Track unfinished tasks with their age and carry-forward count. Completing backlog credits today's total."
        actions={
          <div className="flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1 shadow-xs">
            {(["pending", "completed", "skipped", "all"] as FilterStatus[]).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`btn-press rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition ${
                  filter === tab
                    ? "bg-indigo-600 text-white shadow-xs"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        }
      />

      {/* Backlog Age Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
            Age:
          </span>
          {AGE_FILTERS.map((af) => (
            <button
              key={af.value}
              type="button"
              onClick={() => setAgeFilter(af.value)}
              className={`btn-press rounded-lg border px-3 py-1 text-[11px] font-medium transition ${
                ageFilter === af.value
                  ? "border-indigo-500/40 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400"
                  : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
              }`}
            >
              {af.label}
            </button>
          ))}
        </div>

        {filter === "pending" && items.length > 0 && (
          <div className="rounded-full border border-amber-500/25 bg-amber-500/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-400">
            Previous Day Backlog ({items.length})
          </div>
        )}
      </div>

      {loading ? (
        <PageSkeleton cards={2} />
      ) : items.length === 0 ? (
        <EmptyState
          illustration={<EmptyBacklogIllustration className="h-20 w-24" />}
          title={`No ${filter === "all" ? "" : filter} backlog items`}
          description={
            filter === "pending"
              ? "All caught up for this filter. Keep clearing your daily blocks to maintain zero backlog."
              : "No records match these filters yet."
          }
        />
      ) : (
        <div className="space-y-4">
          {dates.map((originDate) => (
            <div key={originDate} className="tracker-card overflow-hidden">
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]/55 px-4 py-2.5">
                <span className="text-xs font-semibold text-[var(--text-primary)]">
                  Backlog from {formatDisplayDate(originDate)}
                </span>
                <span className="font-mono-tabular text-[11px] text-[var(--text-muted)]">
                  {grouped[originDate].length} {grouped[originDate].length === 1 ? "item" : "items"}
                </span>
              </div>

              <div className="divide-y divide-[var(--border-subtle)]">
                {grouped[originDate].map((item) => {
                  const timer = getTimerByKey(`backlog_${item.id}`);
                  const elapsed = timer ? getLiveTimerSeconds(timer, nowMs) : 0;
                  const isRunning = timer?.status === "running";
                  const isPaused = timer?.status === "paused";
                  const isIdle = !timer || timer.status === "idle";

                  return (
                    <div
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-[var(--bg-hover)]/40"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-md bg-[var(--bg-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
                            {item.subject_name}
                          </span>
                          <span
                            className={`text-sm font-medium ${
                              item.status === "completed"
                                ? "line-through text-[var(--text-muted)]"
                                : item.status === "skipped"
                                  ? "text-[var(--text-muted)]"
                                  : "text-[var(--text-primary)]"
                            }`}
                          >
                            {item.task_title}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium ${getAgeBadgeClass(
                              item.age_days
                            )}`}
                          >
                            <Clock className="h-2.5 w-2.5" />
                            {item.age_label}
                          </span>
                          {item.status === "completed" && item.completion_mode && (
                            <span className="rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                              {item.completion_mode === "stopwatch" ? "Stopwatch" : "Quick"} ·{" "}
                              {formatDurationShort(item.credited_seconds)}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-muted)]">
                          <span>Original date: {formatDisplayDate(item.origin_date)}</span>
                          <span>·</span>
                          <span>Duration: {item.original_target_minutes}m</span>
                          <span>·</span>
                          <span>Carried forward: {item.carry_forward_count}×</span>
                          <span>·</span>
                          <span className="capitalize">Status: {item.status}</span>
                          {item.resolved_date && (
                            <>
                              <span>·</span>
                              <span>Resolved on {formatDisplayDate(item.resolved_date)}</span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {item.status === "pending" ? (
                          <>
                            <div className="flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-1">
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  isRunning
                                    ? "bg-emerald-500 animate-pulse"
                                    : isPaused
                                      ? "bg-amber-500"
                                      : "bg-[var(--border-strong)]"
                                }`}
                              />
                              <span className="font-mono-tabular mr-1 text-xs font-semibold text-[var(--text-primary)]">
                                {formatHMS(elapsed)}
                              </span>
                              {isIdle && (
                                <button
                                  type="button"
                                  onClick={() => handleBacklogTimer(item.id, "start")}
                                  className="btn-press rounded-lg bg-indigo-600 px-2 py-0.5 text-[11px] font-medium text-white hover:bg-indigo-500"
                                >
                                  <Play className="mr-0.5 inline h-3 w-3" />
                                  Start
                                </button>
                              )}
                              {isRunning && (
                                <button
                                  type="button"
                                  onClick={() => handleBacklogTimer(item.id, "pause")}
                                  className="btn-press rounded-lg bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-600 dark:text-amber-400"
                                >
                                  <Pause className="mr-0.5 inline h-3 w-3" />
                                  Pause
                                </button>
                              )}
                              {isPaused && (
                                <button
                                  type="button"
                                  onClick={() => handleBacklogTimer(item.id, "resume")}
                                  className="btn-press rounded-lg bg-indigo-600 px-2 py-0.5 text-[11px] font-medium text-white hover:bg-indigo-500"
                                >
                                  <Play className="mr-0.5 inline h-3 w-3" />
                                  Resume
                                </button>
                              )}
                              {!isIdle && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleBacklogTimer(item.id, "stop")}
                                    className="btn-press rounded-lg px-1.5 py-0.5 text-[11px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                                  >
                                    <Square className="h-3 w-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleBacklogTimer(item.id, "stop", true)}
                                    className="btn-press rounded-lg bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400"
                                  >
                                    <Check className="mr-0.5 inline h-3 w-3" />
                                    Complete
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => enterFocusMode(`backlog_${item.id}`)}
                                    className="btn-press rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
                                  >
                                    <Maximize2 className="h-3 w-3" />
                                  </button>
                                </>
                              )}
                            </div>

                            <button
                              type="button"
                              disabled={!isIdle}
                              onClick={() => handleAction(item.id, "complete")}
                              className="btn-press inline-flex items-center gap-1 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-600 transition hover:bg-emerald-500/20 disabled:cursor-not-allowed disabled:opacity-40 dark:text-emerald-400"
                            >
                              <Check className="h-3.5 w-3.5" />
                              Quick Complete (+{item.original_target_minutes}m)
                            </button>

                            <button
                              type="button"
                              onClick={() => setSkipTarget(item)}
                              className="btn-press inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                            >
                              <SkipForward className="h-3.5 w-3.5" />
                              Skip
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setUndoTarget(item)}
                            className="btn-press inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                          >
                            <RotateCcw className="h-3 w-3" />
                            Undo / Restore
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmModal
        open={Boolean(skipTarget)}
        title="Skip Backlog Task?"
        variant="warning"
        description={
          skipTarget
            ? `Mark "${skipTarget.task_title}" from ${formatDisplayDate(skipTarget.origin_date)} as skipped? It will be moved out of pending backlog.`
            : ""
        }
        confirmLabel="Mark Skipped"
        onConfirm={async () => {
          if (!skipTarget) return;
          const id = skipTarget.id;
          setSkipTarget(null);
          await handleAction(id, "skip");
        }}
        onCancel={() => setSkipTarget(null)}
      />

      <ConfirmModal
        open={Boolean(undoTarget)}
        title="Restore Backlog Task to Pending?"
        variant="warning"
        description={
          undoTarget
            ? undoTarget.status === "completed"
              ? `Undo completion of "${undoTarget.task_title}"? This will reverse ${formatDurationShort(
                  undoTarget.credited_seconds
                )} credited on ${
                  undoTarget.resolved_date ? formatDisplayDate(undoTarget.resolved_date) : "completion"
                } and return it to pending backlog.`
              : `Restore "${undoTarget.task_title}" back to pending backlog?`
            : ""
        }
        confirmLabel="Restore to Pending"
        onConfirm={async () => {
          if (!undoTarget) return;
          const id = undoTarget.id;
          setUndoTarget(null);
          await handleAction(id, "reopen");
        }}
        onCancel={() => setUndoTarget(null)}
      />
    </div>
  );
};
