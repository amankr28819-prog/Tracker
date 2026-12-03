import React, { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  CalendarDays,
  Clock,
  Coins,
  Info,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { formatMinutesAsHours } from "../utils/time";

interface CoinShowcaseCardProps {
  totalCoins: number;
  coinsToday: number;
  coinsThisWeek: number;
  coinsThisMonth?: number;
  remainingMinutesTowardNext: number;
  minutesPerCoin?: number;
  totalEligibleMinutes: number;
  onOpenHistory?: () => void;
  compact?: boolean;
}

const CoinEmblemSvg: React.FC<{ className?: string }> = ({ className = "h-14 w-14" }) => (
  <svg
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <defs>
      <radialGradient id="coinGoldOuter" cx="35%" cy="30%" r="70%">
        <stop offset="0%" stopColor="#fde68a" />
        <stop offset="45%" stopColor="#f59e0b" />
        <stop offset="100%" stopColor="#b45309" />
      </radialGradient>
      <radialGradient id="coinGoldInner" cx="35%" cy="28%" r="75%">
        <stop offset="0%" stopColor="#fef3c7" />
        <stop offset="55%" stopColor="#fbbf24" />
        <stop offset="100%" stopColor="#d97706" />
      </radialGradient>
    </defs>
    <circle cx="32" cy="32" r="28" fill="url(#coinGoldOuter)" />
    <circle cx="32" cy="32" r="22.5" fill="url(#coinGoldInner)" stroke="#fef3c7" strokeOpacity="0.65" strokeWidth="1.5" />
    <path
      d="M32 17L35.6 26.8L46 27.6L38 34.4L40.5 44.6L32 39L23.5 44.6L26 34.4L18 27.6L28.4 26.8L32 17Z"
      fill="#fffbeb"
      fillOpacity="0.92"
    />
  </svg>
);

export const CoinShowcaseCard: React.FC<CoinShowcaseCardProps> = ({
  totalCoins,
  coinsToday,
  coinsThisWeek,
  coinsThisMonth,
  remainingMinutesTowardNext,
  minutesPerCoin = 60,
  totalEligibleMinutes,
  onOpenHistory,
  compact = false,
}) => {
  const [displayedCoins, setDisplayedCoins] = useState(totalCoins);
  const [celebrating, setCelebrating] = useState(false);
  const [gainedDelta, setGainedDelta] = useState(0);
  const mountedCoinsRef = useRef<number | null>(null);

  // Smooth number animation when balance changes + lightweight celebration ONLY on increase after load
  useEffect(() => {
    if (mountedCoinsRef.current === null) {
      mountedCoinsRef.current = totalCoins;
      setDisplayedCoins(totalCoins);
      return;
    }

    const prev = mountedCoinsRef.current;
    if (totalCoins > prev) {
      setGainedDelta(totalCoins - prev);
      setCelebrating(true);
      const celebrateTimer = window.setTimeout(() => setCelebrating(false), 3200);
      mountedCoinsRef.current = totalCoins;

      const startVal = displayedCoins;
      const diff = totalCoins - startVal;
      const steps = Math.min(20, Math.max(6, Math.abs(diff) * 4));
      let frame = 0;
      const id = window.setInterval(() => {
        frame += 1;
        const nextVal = Math.round(startVal + (diff * frame) / steps);
        setDisplayedCoins(nextVal);
        if (frame >= steps) {
          window.clearInterval(id);
          setDisplayedCoins(totalCoins);
        }
      }, 28);

      return () => {
        window.clearInterval(id);
        window.clearTimeout(celebrateTimer);
      };
    }

    mountedCoinsRef.current = totalCoins;
    setDisplayedCoins(totalCoins);
  }, [totalCoins]);

  const progressMin = Math.max(0, Math.min(minutesPerCoin, remainingMinutesTowardNext));
  const pct = Math.min(100, Math.round((progressMin / Math.max(1, minutesPerCoin)) * 100));
  const minsLeft = Math.max(0, minutesPerCoin - progressMin);

  const ringR = 40;
  const ringC = 2 * Math.PI * ringR;
  const ringOffset = ringC - (pct / 100) * ringC;

  return (
    <section
      className={`coin-surface relative overflow-hidden p-5 sm:p-6 ${
        celebrating ? "animate-coin-celebrate" : ""
      }`}
    >
      <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
        {/* Left: Emblem + Balance + Explanation */}
        <div className="flex items-start gap-4">
          <div className="relative shrink-0">
            <div className="animate-coin-float">
              <CoinEmblemSvg className={compact ? "h-14 w-14" : "h-16 w-16"} />
            </div>
            {celebrating && gainedDelta > 0 && (
              <span className="absolute -right-2 -top-2 inline-flex items-center gap-0.5 rounded-full bg-emerald-500 px-2 py-0.5 font-mono-tabular text-[10px] font-bold text-white shadow-sm animate-check-pop">
                <Sparkles className="h-2.5 w-2.5" />+{gainedDelta}
              </span>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/12 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                <Coins className="h-3 w-3" />
                Study Rewards
              </span>
              {coinsToday > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/12 px-2 py-0.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                  +{coinsToday} earned today
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-baseline gap-2.5">
              <span className="font-mono-tabular text-3xl font-bold tracking-tight text-[var(--text-primary)] sm:text-4xl">
                {displayedCoins}
              </span>
              <span className="font-display text-sm font-semibold text-amber-600 dark:text-amber-400">
                {displayedCoins === 1 ? "Lifetime Coin" : "Lifetime Coins"}
              </span>
            </div>

            <p className="flex items-start gap-1.5 text-xs text-[var(--text-secondary)]">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
              <span>
                1 coin = 60 minutes of eligible actual study time. Unused minutes carry forward automatically; paused time is excluded.
              </span>
            </p>
          </div>
        </div>

        {/* Right: Progress Ring + Mini KPI Tiles */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          {/* Next Coin Progress Ring */}
          <div className="flex items-center gap-3.5 rounded-2xl border border-amber-500/25 bg-[var(--bg-surface)]/80 px-4 py-3 backdrop-blur-xs">
            <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
              <svg className="h-24 w-24 -rotate-90" viewBox="0 0 96 96" aria-hidden="true">
                <circle
                  cx="48"
                  cy="48"
                  r={ringR}
                  fill="none"
                  stroke="var(--border-subtle)"
                  strokeWidth="7"
                />
                <circle
                  cx="48"
                  cy="48"
                  r={ringR}
                  fill="none"
                  stroke="#f59e0b"
                  strokeWidth="7"
                  strokeLinecap="round"
                  strokeDasharray={ringC}
                  strokeDashoffset={ringOffset}
                  className="transition-all duration-700"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="font-mono-tabular text-sm font-bold text-[var(--text-primary)]">
                  {pct}%
                </span>
                <span className="text-[10px] font-medium text-[var(--text-muted)]">
                  {progressMin}/{minutesPerCoin}m
                </span>
              </div>
            </div>

            <div className="space-y-1">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                Next Coin #{totalCoins + 1}
              </div>
              <div className="font-mono-tabular text-sm font-semibold text-[var(--text-primary)]">
                {minsLeft} min needed
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">
                Eligible: {formatMinutesAsHours(totalEligibleMinutes)}
              </div>
            </div>
          </div>

          {/* Weekly / Today / Action Tiles */}
          <div className="grid grid-cols-2 gap-2.5 sm:w-48">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/85 p-3">
              <div className="flex items-center gap-1 text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                <TrendingUp className="h-3 w-3 text-emerald-500" />
                This Week
              </div>
              <div className="font-mono-tabular mt-1 text-base font-semibold text-[var(--text-primary)]">
                +{coinsThisWeek}
              </div>
            </div>

            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/85 p-3">
              <div className="flex items-center gap-1 text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                {coinsThisMonth !== undefined ? (
                  <>
                    <CalendarDays className="h-3 w-3 text-amber-500" />
                    This Month
                  </>
                ) : (
                  <>
                    <Clock className="h-3 w-3 text-amber-500" />
                    Today
                  </>
                )}
              </div>
              <div className="font-mono-tabular mt-1 text-base font-semibold text-[var(--text-primary)]">
                +{coinsThisMonth !== undefined ? coinsThisMonth : coinsToday}
              </div>
            </div>

            {onOpenHistory && (
              <button
                type="button"
                onClick={onOpenHistory}
                className="btn-press col-span-2 inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-500/35 bg-amber-500/12 px-3 py-2 text-xs font-semibold text-amber-700 transition hover:bg-amber-500/20 dark:text-amber-300"
              >
                <span>Coin History &amp; Ledger</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
