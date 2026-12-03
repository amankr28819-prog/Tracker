import React, { useEffect, useState } from "react";
import { Coins, Download } from "lucide-react";
import { api } from "../api";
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
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center text-xs text-[var(--text-muted)]">
        Loading coin history...
      </div>
    );
  }

  const pct = Math.min(
    100,
    Math.round((data.remaining_minutes_toward_next / data.minutes_per_coin) * 100)
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
        <div>
          <h1 className="text-xl font-semibold text-[var(--text-primary)]">Coin History</h1>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Study for 60 minutes to earn 1 coin. Coins recalculate automatically whenever study records change.
          </p>
        </div>

        <a
          href={api.exportUrl("coins_csv")}
          download="tracker_coin_history.csv"
          className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
        >
          <Download className="h-3.5 w-3.5" />
          Export Coin History (CSV)
        </a>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-amber-600 dark:text-amber-400">
            <Coins className="h-3.5 w-3.5" />
            Total Coins Earned
          </div>
          <div className="mt-1 font-mono-tabular text-2xl font-semibold text-[var(--text-primary)]">
            {data.total_coins}
          </div>
        </div>
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <div className="text-[11px] text-[var(--text-muted)]">Earned Today</div>
          <div className="mt-1 font-mono-tabular text-2xl font-semibold text-[var(--text-primary)]">
            {data.coins_today}
          </div>
        </div>
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <div className="text-[11px] text-[var(--text-muted)]">This Week</div>
          <div className="mt-1 font-mono-tabular text-2xl font-semibold text-[var(--text-primary)]">
            {data.coins_this_week}
          </div>
        </div>
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <div className="text-[11px] text-[var(--text-muted)]">This Month</div>
          <div className="mt-1 font-mono-tabular text-2xl font-semibold text-[var(--text-primary)]">
            {data.coins_this_month}
          </div>
        </div>
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <div className="text-[11px] text-[var(--text-muted)]">Eligible Study Time</div>
          <div className="mt-1 font-mono-tabular text-2xl font-semibold text-[var(--text-primary)]">
            {formatMinutesAsHours(data.total_eligible_minutes)}
          </div>
        </div>
      </div>

      {/* Progress Toward Next Coin */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Progress Toward Next Coin
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Remaining minutes carry forward across days automatically.
            </p>
          </div>
          <div className="font-mono-tabular text-sm font-semibold text-amber-500">
            {data.remaining_minutes_toward_next} / {data.minutes_per_coin} minutes
          </div>
        </div>

        <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
          <div
            className="h-full rounded-full bg-amber-500 transition-all duration-500"
            style={{ width: `${pct}%` }}
          />
        </div>

        <div className="text-xs text-[var(--text-secondary)]">
          Current eligible time:{" "}
          <strong className="text-[var(--text-primary)]">
            {formatMinutesAsHours(data.total_eligible_minutes)}
          </strong>{" "}
          · Coins earned:{" "}
          <strong className="text-[var(--text-primary)]">{data.total_coins}</strong> ·{" "}
          {data.minutes_per_coin - data.remaining_minutes_toward_next} minutes left until coin #
          {data.total_coins + 1}.
        </div>
      </div>

      {/* Date-wise Coin Progress */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
        <div className="border-b border-[var(--border-subtle)] px-5 py-3.5">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Date-wise Coin Progress
          </h2>
        </div>

        {data.date_progress.length === 0 ? (
          <div className="p-8 text-center text-xs text-[var(--text-muted)]">
            No recorded study sessions yet. Complete tasks, stopwatches, or extra study to start earning coins.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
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
                  <tr key={row.date} className="hover:bg-[var(--bg-subtle)]/30">
                    <td className="px-4 py-2.5 font-medium text-[var(--text-primary)]">
                      {formatDisplayDate(row.date)}
                    </td>
                    <td className="px-4 py-2.5 font-mono-tabular text-[var(--text-secondary)]">
                      {formatMinutesAsHours(row.minutes_studied)}
                    </td>
                    <td className="px-4 py-2.5 font-mono-tabular text-[var(--text-secondary)]">
                      {formatMinutesAsHours(row.cumulative_minutes)}
                    </td>
                    <td className="px-4 py-2.5 font-mono-tabular font-semibold text-amber-500">
                      +{row.coins_earned}
                    </td>
                    <td className="px-4 py-2.5 font-mono-tabular text-[var(--text-primary)]">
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
    </div>
  );
};
