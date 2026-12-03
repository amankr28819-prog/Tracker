import React, { useEffect, useState } from "react";
import { Archive, Check, RotateCcw, SkipForward } from "lucide-react";
import { api } from "../api";
import { ConfirmModal } from "../components/ConfirmModal";
import { useStudy } from "../context/StudyContext";
import type { BacklogItem } from "../types";
import { formatDisplayDate } from "../utils/time";

type FilterStatus = "pending" | "completed" | "skipped" | "all";

export const BacklogPage: React.FC = () => {
  const { refreshDay } = useStudy();
  const [filter, setFilter] = useState<FilterStatus>("pending");
  const [items, setItems] = useState<BacklogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [skipTarget, setSkipTarget] = useState<BacklogItem | null>(null);

  const loadBacklog = async (statusFilter: FilterStatus = filter) => {
    setLoading(true);
    try {
      const res = await api.getBacklog(statusFilter);
      setItems(res.items);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBacklog(filter);
  }, [filter]);

  const handleAction = async (id: number, action: "complete" | "skip" | "reopen") => {
    await api.resolveBacklog(id, action);
    await Promise.all([loadBacklog(filter), refreshDay()]);
  };

  // Group items by origin_date
  const grouped = items.reduce<Record<string, BacklogItem[]>>((acc, item) => {
    (acc[item.origin_date] = acc[item.origin_date] || []).push(item);
    return acc;
  }, {});
  const dates = Object.keys(grouped).sort((a, b) => a.localeCompare(b));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
        <div>
          <h1 className="text-xl font-semibold text-[var(--text-primary)]">Backlog</h1>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Unfinished tasks from previous days carry forward automatically without increasing today&apos;s target.
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1">
          {(["pending", "completed", "skipped", "all"] as FilterStatus[]).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium capitalize transition ${
                filter === tab
                  ? "bg-[var(--bg-subtle)] text-[var(--text-primary)]"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center text-xs text-[var(--text-muted)]">
          Loading backlog...
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-10 text-center">
          <Archive className="mx-auto h-6 w-6 text-[var(--text-muted)]" />
          <div className="mt-2 text-sm font-medium text-[var(--text-primary)]">
            No {filter === "all" ? "" : filter} backlog items
          </div>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            {filter === "pending"
              ? "You are completely caught up with previous days."
              : "No records match this filter yet."}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {dates.map((originDate) => (
            <div
              key={originDate}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
            >
              <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 px-4 py-2.5">
                <span className="text-xs font-semibold text-[var(--text-primary)]">
                  Backlog from {formatDisplayDate(originDate)}
                </span>
              </div>

              <div className="divide-y divide-[var(--border-subtle)]">
                {grouped[originDate].map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded bg-[var(--bg-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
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
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-muted)]">
                        <span>Target: {item.original_target_minutes}m</span>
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

                    <div className="flex items-center gap-1.5">
                      {item.status === "pending" ? (
                        <>
                          <button
                            type="button"
                            onClick={() => handleAction(item.id, "complete")}
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-medium text-emerald-600 transition hover:bg-emerald-500/20 dark:text-emerald-400"
                          >
                            <Check className="h-3.5 w-3.5" />
                            Complete
                          </button>
                          <button
                            type="button"
                            onClick={() => setSkipTarget(item)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                          >
                            <SkipForward className="h-3.5 w-3.5" />
                            Skip
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleAction(item.id, "reopen")}
                          className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                        >
                          <RotateCcw className="h-3 w-3" />
                          Restore to Pending
                        </button>
                      )}
                    </div>
                  </div>
                ))}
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
    </div>
  );
};
