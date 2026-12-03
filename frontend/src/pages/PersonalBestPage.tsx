import React, { useEffect, useState } from "react";
import { Award, Flame, Target } from "lucide-react";
import { api } from "../api";
import type { ConsistencySummary, PersonalBestRecords, ScoreHistoryEntry } from "../types";
import { formatDisplayDate, formatDurationShort } from "../utils/time";

export const PersonalBestPage: React.FC = () => {
  const [records, setRecords] = useState<PersonalBestRecords | null>(null);
  const [consistency, setConsistency] = useState<ConsistencySummary | null>(null);
  const [scores, setScores] = useState<{
    today_score: number;
    yesterday_score: number;
    weekly_average_score: number;
    best_score: { score: number; date: string } | null;
    formula: string;
    history: ScoreHistoryEntry[];
  } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      try {
        const res = await api.getPersonalBest();
        setRecords(res.records);
        setConsistency(res.consistency);
        setScores(res.scores);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  if (loading || !records || !consistency || !scores) {
    return (
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center text-xs text-[var(--text-muted)]">
        Loading personal records...
      </div>
    );
  }

  const cards = [
    {
      title: "Highest Hours in One Day",
      value: records.highest_day ? `${records.highest_day.hours} hrs` : "—",
      sub: records.highest_day
        ? `${formatDisplayDate(records.highest_day.date)}${
            records.highest_day.is_today ? " (Current Today!)" : ""
          }`
        : "No study recorded yet",
    },
    {
      title: "Highest Hours in One Week",
      value: records.highest_week ? `${records.highest_week.hours} hrs` : "—",
      sub: records.highest_week
        ? `${formatDisplayDate(records.highest_week.start_date)} – ${formatDisplayDate(
            records.highest_week.end_date
          )}`
        : "No weekly record yet",
    },
    {
      title: "Highest Hours in One Month",
      value: records.highest_month ? `${records.highest_month.hours} hrs` : "—",
      sub: records.highest_month ? records.highest_month.month_label : "No monthly record yet",
    },
    {
      title: "Highest Daily Study Score",
      value: records.highest_score ? `${records.highest_score.score} / 100` : "—",
      sub: records.highest_score
        ? `Achieved on ${formatDisplayDate(records.highest_score.date)}`
        : "No score yet",
    },
    {
      title: "Longest Study Streak",
      value: records.longest_streak ? `${records.longest_streak.days} days` : "0 days",
      sub:
        records.longest_streak?.start_date && records.longest_streak?.end_date
          ? `${formatDisplayDate(records.longest_streak.start_date)} – ${formatDisplayDate(
              records.longest_streak.end_date
            )}`
          : `Requires ${consistency.consistency_min_minutes}m/day`,
    },
    {
      title: "Most DSA Questions in One Day",
      value: records.most_dsa_questions_day
        ? `${records.most_dsa_questions_day.count} questions`
        : "—",
      sub: records.most_dsa_questions_day
        ? formatDisplayDate(records.most_dsa_questions_day.date)
        : "No completed DSA questions yet",
    },
    {
      title: "Most Consistent Week",
      value: records.most_consistent_week
        ? `${records.most_consistent_week.consistency_percent}%`
        : "—",
      sub: records.most_consistent_week
        ? `${records.most_consistent_week.days_met}/7 days (${formatDisplayDate(
            records.most_consistent_week.start_date
          )})`
        : "No qualifying week yet",
    },
    {
      title: "Most Coins Earned in One Day",
      value: records.most_coins_day ? `${records.most_coins_day.coins} coins` : "—",
      sub: records.most_coins_day
        ? formatDisplayDate(records.most_coins_day.date)
        : "No coins earned yet",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="border-b border-[var(--border-subtle)] pb-4">
        <h1 className="text-xl font-semibold text-[var(--text-primary)]">
          Personal Best, Consistency &amp; Study Score
        </h1>
        <p className="mt-1 text-xs text-[var(--text-secondary)]">
          All records recalculate automatically whenever study records are added, edited, or deleted.
        </p>
      </div>

      {/* Personal Best Grid */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Award className="h-4 w-4 text-indigo-500" />
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">Personal Bests</h2>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {cards.map((c) => (
            <div
              key={c.title}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
            >
              <div className="text-[11px] font-medium text-[var(--text-muted)]">{c.title}</div>
              <div className="mt-1.5 font-mono-tabular text-xl font-semibold text-[var(--text-primary)]">
                {c.value}
              </div>
              <div className="mt-1 text-[11px] text-[var(--text-secondary)]">{c.sub}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Weekly Consistency & Streaks */}
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Flame className="h-4 w-4 text-amber-500" />
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Weekly Consistency &amp; Streaks
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Threshold: {consistency.consistency_min_minutes} minutes/day (configurable in Settings).
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6 text-xs">
          <div className="rounded-lg bg-[var(--bg-subtle)] p-3">
            <div className="text-[10px] text-[var(--text-muted)]">Weekly Consistency</div>
            <div className="mt-1 font-mono-tabular text-base font-semibold text-indigo-500">
              {consistency.weekly_consistency_percent}%
            </div>
          </div>
          <div className="rounded-lg bg-[var(--bg-subtle)] p-3">
            <div className="text-[10px] text-[var(--text-muted)]">Days Meeting Threshold</div>
            <div className="mt-1 font-mono-tabular text-base font-semibold text-[var(--text-primary)]">
              {consistency.days_meeting_min_this_week} / 7
            </div>
          </div>
          <div className="rounded-lg bg-[var(--bg-subtle)] p-3">
            <div className="text-[10px] text-[var(--text-muted)]">Days With Any Study</div>
            <div className="mt-1 font-mono-tabular text-base font-semibold text-[var(--text-primary)]">
              {consistency.days_studied_this_week} / 7
            </div>
          </div>
          <div className="rounded-lg bg-[var(--bg-subtle)] p-3">
            <div className="text-[10px] text-[var(--text-muted)]">Full Target Days</div>
            <div className="mt-1 font-mono-tabular text-base font-semibold text-emerald-500">
              {consistency.days_meeting_full_target_this_week} / 7
            </div>
          </div>
          <div className="rounded-lg bg-[var(--bg-subtle)] p-3">
            <div className="text-[10px] text-[var(--text-muted)]">Current Streak</div>
            <div className="mt-1 font-mono-tabular text-base font-semibold text-[var(--text-primary)]">
              {consistency.current_streak_days} days
            </div>
          </div>
          <div className="rounded-lg bg-[var(--bg-subtle)] p-3">
            <div className="text-[10px] text-[var(--text-muted)]">Total Qualifying Days</div>
            <div className="mt-1 font-mono-tabular text-base font-semibold text-[var(--text-primary)]">
              {consistency.total_qualifying_days}
            </div>
          </div>
        </div>
      </section>

      {/* Daily Study Score Breakdown & History */}
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2">
            <Target className="mt-0.5 h-4 w-4 text-indigo-500" />
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Daily Study Score (0–100)
              </h2>
              <p className="text-xs text-[var(--text-muted)]">{scores.formula}</p>
            </div>
          </div>
          <div className="flex items-center gap-4 text-xs">
            <div>
              <span className="text-[var(--text-muted)]">Today:</span>{" "}
              <strong className="font-mono-tabular text-indigo-500">{scores.today_score}</strong>
            </div>
            <div>
              <span className="text-[var(--text-muted)]">Yesterday:</span>{" "}
              <strong className="font-mono-tabular text-[var(--text-primary)]">
                {scores.yesterday_score}
              </strong>
            </div>
            <div>
              <span className="text-[var(--text-muted)]">7d Avg:</span>{" "}
              <strong className="font-mono-tabular text-[var(--text-primary)]">
                {scores.weekly_average_score}
              </strong>
            </div>
          </div>
        </div>

        {scores.history.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                <tr>
                  <th className="px-3 py-2">Date</th>
                  <th className="px-3 py-2">Score</th>
                  <th className="px-3 py-2">Target (70%)</th>
                  <th className="px-3 py-2">Tasks (20%)</th>
                  <th className="px-3 py-2">Consistency (10%)</th>
                  <th className="px-3 py-2">Actual Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {scores.history.slice(0, 14).map((row) => (
                  <tr key={row.date}>
                    <td className="px-3 py-2 font-medium text-[var(--text-primary)]">
                      {formatDisplayDate(row.date)}
                    </td>
                    <td className="px-3 py-2 font-mono-tabular font-semibold text-indigo-500">
                      {row.score}
                    </td>
                    <td className="px-3 py-2 font-mono-tabular text-[var(--text-secondary)]">
                      {row.target_component}%
                    </td>
                    <td className="px-3 py-2 font-mono-tabular text-[var(--text-secondary)]">
                      {row.task_component}%
                    </td>
                    <td className="px-3 py-2 font-mono-tabular text-[var(--text-secondary)]">
                      {row.consistency_component}%
                    </td>
                    <td className="px-3 py-2 font-mono-tabular text-[var(--text-muted)]">
                      {formatDurationShort(Math.round(row.actual_minutes * 60))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
