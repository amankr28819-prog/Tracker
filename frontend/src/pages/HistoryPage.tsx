import React, { useEffect, useState } from "react";
import { CheckCircle2, Circle, ExternalLink, History as HistoryIcon } from "lucide-react";
import { api } from "../api";
import { EmptyState, PageHeader, PageSkeleton } from "../components/ui/Feedback";
import { EmptyEntriesIllustration } from "../components/ui/Illustrations";
import { SubjectIconBadge, getSubjectMeta } from "../components/ui/SubjectMeta";
import type { DayPayload, HistoryDaySummary } from "../types";
import {
  formatDisplayDate,
  formatDurationShort,
  formatMinutesAsHours,
  formatWeekday,
} from "../utils/time";

export const HistoryPage: React.FC = () => {
  const [days, setDays] = useState<HistoryDaySummary[]>([]);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [detail, setDetail] = useState<DayPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);

  useEffect(() => {
    const load = async () => {
      try {
        const res = await api.getHistory();
        setDays(res.days);
        if (res.days.length > 0) {
          setSelectedDate(res.days[0].date);
        }
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  useEffect(() => {
    if (!selectedDate) return;
    const loadDetail = async () => {
      setDetailLoading(true);
      try {
        const res = await api.getDay(selectedDate);
        setDetail(res);
      } finally {
        setDetailLoading(false);
      }
    };
    loadDetail();
  }, [selectedDate]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Daily Ledger Archive"
        icon={
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-indigo-500/20 bg-indigo-500/10 text-indigo-500">
            <HistoryIcon className="h-5 w-5" />
          </div>
        }
        title="History"
        description="Complete immutable daily records including checklist, stopwatch, and manual extra study entries."
      />

      {loading ? (
        <PageSkeleton cards={3} />
      ) : days.length === 0 ? (
        <EmptyState
          illustration={<EmptyEntriesIllustration className="h-20 w-24" />}
          title="No history recorded yet"
          description="Your daily study logs, tasks, and reflections will appear here once recorded."
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          {/* Date list */}
          <div className="tracker-card self-start divide-y divide-[var(--border-subtle)] overflow-hidden lg:col-span-1">
            {days.map((d) => {
              const active = selectedDate === d.date;
              return (
                <button
                  key={d.date}
                  type="button"
                  onClick={() => setSelectedDate(d.date)}
                  className={`flex w-full items-center justify-between px-4 py-3.5 text-left transition ${
                    active
                      ? "bg-indigo-500/[0.07] shadow-[inset_3px_0_0_0_#6366f1]"
                      : "hover:bg-[var(--bg-hover)]/60"
                  }`}
                >
                  <div>
                    <div className="text-xs font-semibold text-[var(--text-primary)]">
                      {formatDisplayDate(d.date)}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                      {formatWeekday(d.date)} · {d.completed_tasks}/
                      {d.completed_tasks + d.pending_tasks} tasks
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-mono-tabular text-xs font-semibold text-[var(--text-primary)]">
                      {formatDurationShort(d.total_seconds)}
                    </div>
                    <div className="text-[10px] text-[var(--text-muted)]">
                      Score {d.daily_score} · +{d.coins_earned}c{d.has_journal ? " · Journal" : ""}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Detail panel */}
          <div className="lg:col-span-2">
            {detailLoading || !detail ? (
              <PageSkeleton cards={2} />
            ) : (
              <div className="space-y-4">
                <div className="tracker-card p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="text-xs font-medium text-[var(--text-muted)]">
                        {formatWeekday(detail.date)}
                      </div>
                      <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
                        {formatDisplayDate(detail.date)}
                      </h2>
                    </div>
                    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/55 px-3.5 py-2 text-right">
                      <div className="font-mono-tabular text-lg font-semibold text-[var(--text-primary)]">
                        {formatDurationShort(detail.studied_seconds)}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)]">
                        Target: {formatMinutesAsHours(detail.daily_target_minutes)} (
                        {detail.progress_percent}%)
                      </div>
                    </div>
                  </div>

                  {/* Source Breakdown */}
                  <div className="mt-3 flex flex-wrap gap-3 text-[11px] text-[var(--text-secondary)]">
                    <span>
                      Checklist:{" "}
                      <strong className="text-[var(--text-primary)]">
                        {formatDurationShort(detail.checklist_seconds)}
                      </strong>
                    </span>
                    <span>·</span>
                    <span>
                      Stopwatch:{" "}
                      <strong className="text-[var(--text-primary)]">
                        {formatDurationShort(detail.stopwatch_seconds)}
                      </strong>
                    </span>
                    <span>·</span>
                    <span>
                      Extra:{" "}
                      <strong className="text-indigo-500">
                        {formatDurationShort(detail.extra_seconds)}
                      </strong>
                    </span>
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
                    {(["dsa", "deep_learning", "advanced_ml", "sql", "english", "other"] as const).map(
                      (skey) => {
                        const sMeta = getSubjectMeta(skey);
                        return (
                          <div
                            key={skey}
                            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/55 p-2.5"
                          >
                            <div className="flex items-center gap-1.5">
                              <SubjectIconBadge subjectKey={skey} size="sm" />
                              <span className="truncate text-[10px] font-medium text-[var(--text-muted)]">
                                {sMeta.label}
                              </span>
                            </div>
                            <div className="font-mono-tabular mt-1.5 text-xs font-semibold text-[var(--text-primary)]">
                              {formatDurationShort(detail.subject_seconds[skey] || 0)}
                            </div>
                          </div>
                        );
                      }
                    )}
                  </div>

                  <div className="mt-4 flex flex-wrap gap-4 border-t border-[var(--border-subtle)] pt-3 text-xs text-[var(--text-secondary)]">
                    <span>
                      Daily Score:{" "}
                      <strong className="text-indigo-500">
                        {detail.daily_score.score} / 100
                      </strong>
                    </span>
                    <span>
                      Coins Earned:{" "}
                      <strong className="text-amber-500">
                        +{detail.coin_summary.coins_earned_on_date}
                      </strong>
                    </span>
                    <span>
                      Revision Topic:{" "}
                      <strong className="text-[var(--text-primary)]">
                        {detail.revision_topic || "—"}
                      </strong>
                    </span>
                    <span>
                      Completed Tasks:{" "}
                      <strong className="text-emerald-500">
                        {detail.completed_tasks_count}
                      </strong>
                    </span>
                    <span>
                      Pending Tasks:{" "}
                      <strong className="text-[var(--text-primary)]">
                        {detail.pending_tasks_count}
                      </strong>
                    </span>
                  </div>
                </div>

                {/* Extra Study Entries for that date */}
                {detail.extra_entries.length > 0 && (
                  <div className="tracker-card p-5 space-y-2.5">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Manual Extra Study Entries
                    </h3>
                    <div className="divide-y divide-[var(--border-subtle)]">
                      {detail.extra_entries.map((entry) => (
                        <div
                          key={entry.id}
                          className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs first:pt-0 last:pb-0"
                        >
                          <div>
                            <span className="rounded-md bg-indigo-500/10 px-2 py-0.5 text-[11px] font-medium text-indigo-500">
                              {entry.subject_name}
                            </span>{" "}
                            <span className="ml-1 font-medium text-[var(--text-primary)]">
                              {entry.description || "Extra study"}
                            </span>
                            {entry.notes && (
                              <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                                {entry.notes}
                              </div>
                            )}
                          </div>
                          <span className="font-mono-tabular font-semibold text-[var(--text-primary)]">
                            {formatMinutesAsHours(entry.duration_minutes)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Tasks & DSA Questions for that date */}
                {detail.tasks.length > 0 && (
                  <div className="tracker-card p-5 space-y-3">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Tasks &amp; Questions
                    </h3>
                    <div className="divide-y divide-[var(--border-subtle)]">
                      {detail.tasks.map((task) => (
                        <div key={task.id} className="py-2.5 first:pt-0 last:pb-0">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5">
                              {task.status === "completed" ? (
                                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                              ) : (
                                <Circle className="h-4 w-4 text-[var(--text-muted)]" />
                              )}
                              <span className="text-xs font-medium text-[var(--text-primary)]">
                                {task.title}
                              </span>
                              {task.dsa_details?.question_name && (
                                <span className="text-xs font-medium text-indigo-500">
                                  — {task.dsa_details.question_name}
                                </span>
                              )}
                              {task.dsa_details?.difficulty && (
                                <span className="rounded-md bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] text-[var(--text-secondary)]">
                                  {task.dsa_details.difficulty}
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
                              {task.dsa_details?.topic && (
                                <span>{task.dsa_details.topic}</span>
                              )}
                              {task.dsa_details?.leetcode_url && (
                                <a
                                  href={task.dsa_details.leetcode_url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-0.5 text-indigo-500 hover:underline"
                                >
                                  Link <ExternalLink className="h-3 w-3" />
                                </a>
                              )}
                            </div>
                          </div>

                          {(task.notes || task.dsa_details?.notes) && (
                            <div className="mt-1 pl-6 text-[11px] text-[var(--text-muted)]">
                              Notes: {task.dsa_details?.notes || task.notes}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Backlog created from that day */}
                {detail.backlog_created_from_day.length > 0 && (
                  <div className="tracker-card p-5 space-y-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Backlog Created From This Day
                    </h3>
                    <div className="space-y-1.5">
                      {detail.backlog_created_from_day.map((b) => (
                        <div
                          key={b.id}
                          className="flex items-center justify-between text-xs text-[var(--text-secondary)]"
                        >
                          <span>
                            [{b.subject_name}] {b.task_title}
                          </span>
                          <span className="capitalize text-[11px] text-[var(--text-muted)]">
                            {b.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Linked Journal Entries */}
                {detail.journal_entries.length > 0 && (
                  <div className="tracker-card p-5 space-y-2.5">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Study Journal Reflection
                    </h3>
                    {detail.journal_entries.map((j) => (
                      <div key={j.id} className="space-y-1.5 text-xs text-[var(--text-secondary)]">
                        {j.studied_text && (
                          <div>
                            <strong className="text-[var(--text-primary)]">Studied:</strong>{" "}
                            {j.studied_text}
                          </div>
                        )}
                        {j.understood_text && (
                          <div>
                            <strong className="text-[var(--text-primary)]">Understood:</strong>{" "}
                            {j.understood_text}
                          </div>
                        )}
                        {j.difficult_text && (
                          <div>
                            <strong className="text-[var(--text-primary)]">Difficult:</strong>{" "}
                            {j.difficult_text}
                          </div>
                        )}
                        {j.revise_text && (
                          <div>
                            <strong className="text-[var(--text-primary)]">To Revise:</strong>{" "}
                            {j.revise_text}
                          </div>
                        )}
                        {j.general_notes && (
                          <div>
                            <strong className="text-[var(--text-primary)]">Notes:</strong>{" "}
                            {j.general_notes}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {/* Day Notes */}
                <div className="tracker-card p-5">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Notes
                  </h3>
                  <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-[var(--text-secondary)]">
                    {detail.notes || "No notes recorded for this date."}
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
