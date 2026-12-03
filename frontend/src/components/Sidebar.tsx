import React from "react";
import {
  Archive,
  Award,
  BarChart3,
  BookOpenText,
  CalendarDays,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Coins,
  Flame,
  History,
  LayoutDashboard,
  Maximize2,
  Pause,
  Play,
  Settings,
  X,
} from "lucide-react";
import { useStudy } from "../context/StudyContext";
import type { NavPage } from "../types";
import { formatHMS, getLiveTimerSeconds } from "../utils/time";

interface SidebarProps {
  activePage: NavPage;
  onSelectPage: (page: NavPage) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activePage,
  onSelectPage,
  mobileOpen,
  onCloseMobile,
  collapsed,
  onToggleCollapse,
}) => {
  const { dayData, nowMs, timerAction, enterFocusMode } = useStudy();

  const activeOrPausedTimer =
    dayData?.timers.find((t) => t.status === "running") ||
    dayData?.timers.find((t) => t.status === "paused") ||
    null;

  const navItems: Array<{
    id: NavPage;
    label: string;
    icon: React.ReactNode;
    badge?: number;
    matches?: NavPage[];
  }> = [
    { id: "dashboard", label: "Dashboard", icon: <LayoutDashboard className="h-4 w-4 shrink-0" /> },
    {
      id: "checklist",
      label: "Daily Checklist",
      icon: <CheckSquare className="h-4 w-4 shrink-0" />,
      matches: ["checklist", "dsa", "deep_learning", "advanced_ml", "sql", "english"],
    },
    {
      id: "backlog",
      label: "Backlog",
      icon: <Archive className="h-4 w-4 shrink-0" />,
      badge: dayData?.backlog_pending_count || 0,
    },
    { id: "analytics", label: "Analytics", icon: <BarChart3 className="h-4 w-4 shrink-0" /> },
    { id: "heatmap", label: "Study Heatmap", icon: <Flame className="h-4 w-4 shrink-0" /> },
    { id: "calendar", label: "Calendar", icon: <CalendarDays className="h-4 w-4 shrink-0" /> },
    { id: "history", label: "History", icon: <History className="h-4 w-4 shrink-0" /> },
    { id: "journal", label: "Study Journal", icon: <BookOpenText className="h-4 w-4 shrink-0" /> },
    { id: "personal_best", label: "Personal Best", icon: <Award className="h-4 w-4 shrink-0" /> },
    { id: "coins", label: "Coin History", icon: <Coins className="h-4 w-4 shrink-0" /> },
    { id: "settings", label: "Settings", icon: <Settings className="h-4 w-4 shrink-0" /> },
  ];

  const handleNav = (id: NavPage) => {
    onSelectPage(id);
    onCloseMobile();
  };

  const renderContent = (isCollapsed: boolean) => (
    <div className="flex h-full flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-surface)]">
      {/* Brand Header with Custom Logo */}
      <div className="flex h-14 items-center justify-between border-b border-[var(--border-subtle)] px-3">
        <button
          type="button"
          onClick={() => handleNav("dashboard")}
          className="flex items-center gap-2.5 text-left overflow-hidden"
          title="Tracker Dashboard"
        >
          <img
            src="/logo.png"
            alt="Tracker Logo"
            className="h-9 w-auto shrink-0 rounded-md bg-white/95 p-0.5 object-contain"
          />
          {!isCollapsed && (
            <div className="truncate">
              <div className="text-sm font-semibold leading-none text-[var(--text-primary)]">
                Tracker
              </div>
              <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                Personal Study Tracker
              </div>
            </div>
          )}
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          className="rounded-md p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] lg:hidden"
          aria-label="Close sidebar"
        >
          <X className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={onToggleCollapse}
          className="hidden rounded-md p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] lg:inline-flex"
          title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-label="Toggle sidebar collapse"
        >
          {isCollapsed ? (
            <ChevronRight className="h-4 w-4" />
          ) : (
            <ChevronLeft className="h-4 w-4" />
          )}
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-0.5">
        {navItems.map((item) => {
          const isActive = item.matches
            ? item.matches.includes(activePage)
            : activePage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNav(item.id)}
              title={isCollapsed ? item.label : undefined}
              className={`flex w-full items-center ${
                isCollapsed ? "justify-center px-2" : "justify-between px-2.5"
              } rounded-lg py-2 text-[13px] font-medium transition ${
                isActive
                  ? "bg-[var(--bg-subtle)] text-[var(--text-primary)] shadow-[inset_2px_0_0_0_#6366f1]"
                  : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <span className={isActive ? "text-indigo-500" : "text-[var(--text-muted)]"}>
                  {item.icon}
                </span>
                {!isCollapsed && <span className="truncate">{item.label}</span>}
              </span>
              {!isCollapsed && item.badge !== undefined && item.badge > 0 && (
                <span className="rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Active Timer Mini-Card */}
      {activeOrPausedTimer && !isCollapsed && (
        <div className="mx-3 mb-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-secondary)]">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  activeOrPausedTimer.status === "running"
                    ? "bg-emerald-500 animate-pulse"
                    : "bg-amber-500"
                }`}
              />
              {activeOrPausedTimer.status === "running" ? "Active Stopwatch" : "Paused Stopwatch"}
            </span>
            <button
              type="button"
              onClick={() => enterFocusMode(activeOrPausedTimer.timer_key)}
              className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              title="Open Focus Mode"
            >
              <Maximize2 className="h-3 w-3" />
            </button>
          </div>
          <div className="mt-1 truncate text-xs font-medium text-[var(--text-primary)]">
            {activeOrPausedTimer.label}
          </div>
          <div className="mt-2 flex items-center justify-between">
            <span className="font-mono-tabular text-sm font-semibold text-[var(--text-primary)]">
              {formatHMS(getLiveTimerSeconds(activeOrPausedTimer, nowMs))}
            </span>
            {activeOrPausedTimer.status === "running" ? (
              <button
                type="button"
                onClick={() => timerAction(activeOrPausedTimer.timer_key, "pause")}
                className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <Pause className="inline h-3 w-3 mr-1" />
                Pause
              </button>
            ) : (
              <button
                type="button"
                onClick={() => timerAction(activeOrPausedTimer.timer_key, "resume")}
                className="rounded-md bg-indigo-600 px-2 py-1 text-[11px] font-medium text-white hover:bg-indigo-500"
              >
                <Play className="inline h-3 w-3 mr-1" />
                Resume
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );

  return (
    <>
      <aside
        className={`hidden shrink-0 transition-all duration-200 lg:block ${
          collapsed ? "w-16" : "w-60"
        }`}
      >
        {renderContent(collapsed)}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div className="fixed inset-0 bg-black/50" onClick={onCloseMobile} />
          <div className="relative z-10 w-64 max-w-[80vw]">{renderContent(false)}</div>
        </div>
      )}
    </>
  );
};
