import React, { useEffect, useState } from "react";
import { CalendarDays, Clock, Coins, Download, History, Sparkles, TrendingUp } from "lucide-react";
import { api } from "../api";
import { CoinShowcaseCard } from "../components/CoinShowcaseCard";
import { EmptyState, PageHeader, PageSkeleton } from "../components/ui/Feedback";
import { EmptyEntriesIllustration } from "../components/ui/Illustrations";
import type { CoinSummaryPayload } from "../types";
import { formatDisplayDate, formatMinutesAsHours } from "../utils/time";

export const CoinHistoryPage: React.FC = () => {
  const [data, setData] = useState<CoinSummaryPayload | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      try {
        const res = await api.getCoins();
        setData(res);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  if (loading || !data) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="Study Rewards"
          icon={
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-500/25 bg-amber-500/12 text-amber-500">
              <Coins className="h-5 w-5" />
            </div>
          }
          title="Coins & Reward History"
          description="1 coin = 60 minutes of eligible actual study time. Unused minutes carry forward across days."
        />
        <PageSkeleton cards={3} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Study Rewards"
        icon={
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-500/25 bg-amber-500/12 text-amber-500">
            <Coins className="h-5 w-5" />
          </div>
        }
        title="Coins & Reward History"
        description="Earn 1 coin per 60 completed minutes of eligible study. Undo, edit, and delete actions recalculate automatically."
        actions={
          <button
            type="button"
            onClick={() => api.downloadExport("coins_csv", "tracker_coin_history.csv")}
            title="Download full coin history as CSV"
            className="btn-press inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            <Download className="h-3.5 w-3.5" />
            Export Coin History (CSV)
          </button>
        }
      />

      {/* Flagship Coin Balance & Progress Ring */}
      <CoinShowcaseCard
        totalCoins={data.total_coins}
        coinsToday={data.coins_today}
        coinsThisWeek={data.coins_this_week}
        coinsThisMonth={data.coins_this_month}
        remainingMinutesTowardNext={data.remaining_minutes_toward_next}
        minutesPerCoin={data.minutes_per_coin}
        totalEligibleMinutes={data.total_eligible_minutes}
      />

      {/* Quick Reward Stats Row */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="tracker-card tracker-card-interactive p-4">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-muted)]">
            <Sparkles className="h-3.5 w-3.5 text-emerald-500" />
            Earned Today
          </div>
          <div className="font-mono-tabular mt-1.5 text-xl font-semibold text-emerald-600 dark:text-emerald-400">
            +{data.coins_today}
          </div>
        </div>
        <div className="tracker-card tracker-card-interactive p-4">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-muted)]">
            <TrendingUp className="h-3.5 w-3.5 text-amber-500" />
            This Week
          </div>
          <div className="font-mono-tabular mt-1.5 text-xl font-semibold text-[var(--text-primary)]">
            +{data.coins_this_week}
          </div>
        </div>
        <div className="tracker-card tracker-card-interactive p-4">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-muted)]">
            <CalendarDays className="h-3.5 w-3.5 text-amber-500" />
            This Month
          </div>
          <div className="font-mono-tabular mt-1.5 text-xl font-semibold text-[var(--text-primary)]">
            +{data.coins_this_month}
          </div>
        </div>
        <div className="tracker-card tracker-card-interactive p-4">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-muted)]">
            <Clock className="h-3.5 w-3.5 text-sky-500" />
            Total Credited Time
          </div>
          <div className="font-mono-tabular mt-1.5 text-xl font-semibold text-[var(--text-primary)]">
            {formatMinutesAsHours(data.total_eligible_minutes)}
          </div>
        </div>
      </div>

      {/* Date-wise Coin Progress */}
      <div className="tracker-card overflow-hidden">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-amber-500" />
            <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
              Date-wise Coin Progress
            </h2>
          </div>
          <span className="font-mono-tabular text-[11px] text-[var(--text-muted)]">
            {data.date_progress.length} {data.date_progress.length === 1 ? "day" : "days"}
          </span>
        </div>

        {data.date_progress.length === 0 ? (
          <div className="p-6">
            <EmptyState
              illustration={<EmptyEntriesIllustration className="h-16 w-20" />}
              title="No recorded study sessions yet"
              description="Complete tasks, stopwatches, or extra study to start earning coins (60m = 1 coin)."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]/55 text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                <tr>
                  <th className="px-4 py-2.5">Date</th>
                  <th className="px-4 py-2.5">Studied</th>
                  <th className="px-4 py-2.5">Cumulative Eligible</th>
                  <th className="px-4 py-2.5">Coins Earned</th>
                  <th className="px-4 py-2.5">Total Coins</th>
                  <th className="px-4 py-2.5">Carry-Forward</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {data.date_progress.map((row) => (
                  <tr key={row.date} className="transition-colors hover:bg-[var(--bg-hover)]/40">
                    <td className="px-4 py-2.5 font-medium text-[var(--text-primary)]">
                      {formatDisplayDate(row.date)}
                    </td>
                    <td className="px-4 py-2.5 font-mono-tabular text-[var(--text-secondary)]">
                      {formatMinutesAsHours(row.minutes_studied)}
                    </td>
                    <td className="px-4 py-2.5 font-mono-tabular text-[var(--text-secondary)]">
                      {formatMinutesAsHours(row.cumulative_minutes)}
                    </td>
                    <td className="px-4 py-2.5 font-mono-tabular">
                      {row.coins_earned > 0 ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/12 px-2 py-0.5 font-semibold text-emerald-600 dark:text-emerald-400">
                          +{row.coins_earned}
                        </span>
                      ) : (
                        <span className="text-[var(--text-muted)]">0</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 font-mono-tabular font-semibold text-amber-600 dark:text-amber-400">
                      {row.cumulative_coins}
                    </td>
                    <td className="px-4 py-2.5 font-mono-tabular text-[var(--text-muted)]">
                      {row.carry_forward_minutes}/60m
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Auditable Coin Balance & Related Activity History */}
      <div className="tracker-card overflow-hidden">
        <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] px-5 py-3.5">
          <History className="h-4 w-4 text-amber-500" />
          <div>
            <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
              Coin Balance &amp; Activity Audit History
            </h2>
            <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
              Every task completion, undo, stopwatch log, and extra study edit is audited here with credited minutes.
            </p>
          </div>
        </div>

        {!data.transactions || data.transactions.length === 0 ? (
          <div className="p-6">
            <EmptyState
              illustration={<EmptyEntriesIllustration className="h-16 w-20" />}
              title="No balance transactions recorded yet"
              description="Once you log study time, every credited minute and coin recalculation appears here."
            />
          </div>
        ) : (
          <div className="max-h-80 divide-y divide-[var(--border-subtle)] overflow-y-auto">
            {data.transactions.map((tx) => (
              <div
                key={tx.id}
                className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-xs transition-colors hover:bg-[var(--bg-hover)]/40"
              >
                <div className="flex items-start gap-2.5">
                  <span
                    className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${
                      tx.delta_coins > 0
                        ? "border-emerald-500/25 bg-emerald-500/12 text-emerald-500"
                        : tx.delta_coins < 0
                          ? "border-rose-500/25 bg-rose-500/12 text-rose-500"
                          : "border-amber-500/20 bg-amber-500/10 text-amber-500"
                    }`}
                  >
                    <Coins className="h-3.5 w-3.5" />
                  </span>
                  <div>
                    <div className="font-medium text-[var(--text-primary)]">{tx.reason}</div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                      <span>{formatDisplayDate(tx.event_date)}</span>
                      <span>·</span>
                      <span className="font-mono-tabular">
                        {tx.delta_minutes >= 0 ? `+${tx.delta_minutes}` : tx.delta_minutes} min credited
                      </span>
                      <span>·</span>
                      <span>Total eligible: {tx.eligible_minutes_after}m</span>
                    </div>
                  </div>
                </div>
                <div className="font-mono-tabular text-right">
                  <span
                    className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      tx.delta_coins > 0
                        ? "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
                        : tx.delta_coins < 0
                          ? "bg-rose-500/12 text-rose-500"
                          : "bg-[var(--bg-subtle)] text-[var(--text-muted)]"
                    }`}
                  >
                    {tx.delta_coins > 0 ? `+${tx.delta_coins}` : tx.delta_coins} coin
                    {Math.abs(tx.delta_coins) === 1 ? "" : "s"}
                  </span>
                  <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                    Balance: {tx.balance_after}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
