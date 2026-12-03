import React from "react";
import {
  Archive,
  Award,
  BarChart3,
  BookOpenText,
  BrainCircuit,
  CalendarDays,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Code2,
  Coins,
  Cpu,
  Database,
  Flame,
  History,
  LayoutDashboard,
  Maximize2,
  MessageSquareQuote,
  Pause,
  Play,
  Settings,
  Trophy,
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

interface NavItem {
  id: NavPage;
  label: string;
  icon: React.ReactNode;
  iconColor?: string;
  badge?: number;
  matches?: NavPage[];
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

  const sqlActive = dayData ? dayData.sql_progress.active_for_date : true;

  const groups: Array<{ title: string; items: NavItem[] }> = [
    {
      title: "Daily Flow",
      items: [
        {
          id: "dashboard",
          label: "Dashboard",
          icon: <LayoutDashboard className="h-4 w-4 shrink-0" />,
          iconColor: "text-indigo-500",
        },
        {
          id: "checklist",
          label: "Daily Checklist",
          icon: <CheckSquare className="h-4 w-4 shrink-0" />,
          iconColor: "text-emerald-500",
          badge: dayData?.pending_tasks_count || 0,
        },
        {
          id: "backlog",
          label: "Backlog",
          icon: <Archive className="h-4 w-4 shrink-0" />,
          iconColor: "text-amber-500",
          badge: dayData?.backlog_pending_count || 0,
        },
      ],
    },
    {
      title: "Subjects",
      items: [
        { id: "dsa", label: "DSA", icon: <Code2 className="h-4 w-4 shrink-0" />, iconColor: "text-indigo-500" },
        { id: "deep_learning", label: "Deep Learning", icon: <BrainCircuit className="h-4 w-4 shrink-0" />, iconColor: "text-violet-500" },
        { id: "advanced_ml", label: "Advanced ML", icon: <Cpu className="h-4 w-4 shrink-0" />, iconColor: "text-cyan-500" },
        ...(sqlActive
          ? [{ id: "sql" as NavPage, label: "SQL", icon: <Database className="h-4 w-4 shrink-0" />, iconColor: "text-emerald-500" }]
          : []),
        { id: "english", label: "English Speaking", icon: <MessageSquareQuote className="h-4 w-4 shrink-0" />, iconColor: "text-orange-500" },
      ],
    },
    {
      title: "Progress & Insights",
      items: [
        { id: "analytics", label: "Analytics", icon: <BarChart3 className="h-4 w-4 shrink-0" />, iconColor: "text-sky-500" },
        { id: "heatmap", label: "Study Heatmap", icon: <Flame className="h-4 w-4 shrink-0" />, iconColor: "text-orange-500" },
        { id: "calendar", label: "Calendar", icon: <CalendarDays className="h-4 w-4 shrink-0" />, iconColor: "text-indigo-500" },
        { id: "history", label: "History", icon: <History className="h-4 w-4 shrink-0" />, iconColor: "text-cyan-500" },
        { id: "journal", label: "Study Journal", icon: <BookOpenText className="h-4 w-4 shrink-0" />, iconColor: "text-violet-500" },
        { id: "personal_best", label: "Personal Best", icon: <Trophy className="h-4 w-4 shrink-0" />, iconColor: "text-amber-500" },
        { id: "coins", label: "Coin History", icon: <Coins className="h-4 w-4 shrink-0" />, iconColor: "text-amber-500" },
        { id: "settings", label: "Settings", icon: <Settings className="h-4 w-4 shrink-0" />, iconColor: "text-[var(--text-secondary)]" },
      ],
    },
  ];

  const handleNav = (id: NavPage) => {
    onSelectPage(id);
    onCloseMobile();
  };

  const renderContent = (isCollapsed: boolean) => (
    <div className="flex h-full flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-surface)]">
      {/* Brand Header with Custom Logo */}
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-[var(--border-subtle)] px-3.5">
        <button
          type="button"
          onClick={() => handleNav("dashboard")}
          className="flex items-center gap-2.5 text-left overflow-hidden btn-press"
          title="Tracker Dashboard"
        >
          <img
            src="/logo.png"
            alt="Tracker Logo"
            className="h-9 w-auto shrink-0 rounded-md bg-white/95 p-0.5 object-contain shadow-xs"
          />
          {!isCollapsed && (
            <div className="truncate">
              <div className="font-display text-sm font-semibold leading-none tracking-tight text-[var(--text-primary)]">
                Tracker
              </div>
              <div className="mt-1 text-[11px] font-medium text-[var(--text-muted)]">
                Personal Study Tracker
              </div>
            </div>
          )}
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] lg:hidden"
          aria-label="Close sidebar"
        >
          <X className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={onToggleCollapse}
          className="hidden rounded-lg p-1.5 text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] lg:inline-flex"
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

      {/* Grouped Navigation */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4">
        {groups.map((group) => (
          <div key={group.title} className="space-y-0.5">
            {!isCollapsed && (
              <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                {group.title}
              </div>
            )}
            {group.items.map((item) => {
              const isActive = item.matches
                ? item.matches.includes(activePage)
                : activePage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNav(item.id)}
                  title={isCollapsed ? item.label : undefined}
                  className={`btn-press flex w-full items-center ${
                    isCollapsed ? "justify-center px-2" : "justify-between px-2.5"
                  } rounded-lg py-2 text-[13px] font-medium transition ${
                    isActive
                      ? "bg-[var(--bg-subtle)] text-[var(--text-primary)] shadow-[inset_2.5px_0_0_0_var(--accent)]"
                      : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span className={`transition-transform group-hover:scale-105 ${isActive ? (item.iconColor || "text-indigo-500") : (item.iconColor || "text-[var(--text-muted)]")} ${!isActive ? "opacity-80" : ""}`}>
                      {item.icon}
                    </span>
                    {!isCollapsed && <span className="truncate">{item.label}</span>}
                  </span>
                  {!isCollapsed && item.badge !== undefined && item.badge > 0 && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 font-mono-tabular text-[10px] font-semibold ${
                        item.id === "backlog"
                          ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                          : "bg-[var(--bg-hover)] text-[var(--text-secondary)]"
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Active Timer Mini-Card */}
      {activeOrPausedTimer && !isCollapsed && (
        <div className="mx-3 mb-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--text-secondary)]">
              <span
                className={`h-2 w-2 rounded-full ${
                  activeOrPausedTimer.status === "running"
                    ? "bg-emerald-500 animate-pulse"
                    : "bg-amber-500"
                }`}
              />
              {activeOrPausedTimer.status === "running" ? "Live Stopwatch" : "Paused"}
            </span>
            <button
              type="button"
              onClick={() => enterFocusMode(activeOrPausedTimer.timer_key)}
              className="rounded-md p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              title="Open Focus Mode"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="mt-1 truncate text-xs font-medium text-[var(--text-primary)]">
            {activeOrPausedTimer.label}
          </div>
          <div className="mt-2.5 flex items-center justify-between">
            <span className="font-mono-tabular text-base font-semibold text-[var(--text-primary)]">
              {formatHMS(getLiveTimerSeconds(activeOrPausedTimer, nowMs))}
            </span>
            {activeOrPausedTimer.status === "running" ? (
              <button
                type="button"
                onClick={() => timerAction(activeOrPausedTimer.timer_key, "pause")}
                className="btn-press rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-600 hover:bg-amber-500/20 dark:text-amber-400"
              >
                <Pause className="inline h-3 w-3 mr-1" />
                Pause
              </button>
            ) : (
              <button
                type="button"
                onClick={() => timerAction(activeOrPausedTimer.timer_key, "resume")}
                className="btn-press rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-indigo-500"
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
          collapsed ? "w-16" : "w-64"
        }`}
      >
        <div className="sticky top-0 h-screen">{renderContent(collapsed)}</div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/55 backdrop-blur-[2px]"
            onClick={onCloseMobile}
          />
          <div className="relative z-10 h-full w-72 max-w-[85vw] animate-page-enter">
            {renderContent(false)}
          </div>
        </div>
      )}
    </>
  );
};
