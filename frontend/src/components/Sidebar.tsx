import React from "react";
import {
  Archive,
  BarChart3,
  BookOpen,
  Brain,
  Code2,
  Cpu,
  Database,
  History,
  LayoutDashboard,
  Maximize2,
  MessageSquare,
  Moon,
  Pause,
  Play,
  Settings,
  Sun,
  X,
} from "lucide-react";
import { useStudy } from "../context/StudyContext";
import { formatHMS, getLiveTimerSeconds } from "../utils/time";

export type NavPage =
  | "dashboard"
  | "dsa"
  | "deep_learning"
  | "advanced_ml"
  | "sql"
  | "english"
  | "backlog"
  | "analytics"
  | "history"
  | "settings";

interface SidebarProps {
  activePage: NavPage;
  onSelectPage: (page: NavPage) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activePage,
  onSelectPage,
  mobileOpen,
  onCloseMobile,
}) => {
  const { dayData, settings, toggleTheme, nowMs, timerAction, enterFocusMode } = useStudy();

  const activeOrPausedTimer =
    dayData?.timers.find((t) => t.status === "running") ||
    dayData?.timers.find((t) => t.status === "paused") ||
    null;

  const isSubjectEnabled = (key: string) => {
    const subj = dayData?.subjects.find((s) => s.key === key);
    return subj ? subj.enabled : true;
  };

  const navGroups: Array<{
    title: string;
    items: Array<{ id: NavPage; label: string; icon: React.ReactNode; badge?: number; hidden?: boolean }>;
  }> = [
    {
      title: "Overview",
      items: [
        { id: "dashboard", label: "Dashboard", icon: <LayoutDashboard className="h-4 w-4" /> },
        {
          id: "backlog",
          label: "Backlog",
          icon: <Archive className="h-4 w-4" />,
          badge: dayData?.backlog_pending_count || 0,
        },
      ],
    },
    {
      title: "Subjects",
      items: [
        {
          id: "dsa",
          label: "DSA",
          icon: <Code2 className="h-4 w-4" />,
          hidden: !isSubjectEnabled("dsa"),
        },
        {
          id: "deep_learning",
          label: "Deep Learning",
          icon: <Brain className="h-4 w-4" />,
          hidden: !isSubjectEnabled("deep_learning"),
        },
        {
          id: "advanced_ml",
          label: "Advanced ML",
          icon: <Cpu className="h-4 w-4" />,
          hidden: !isSubjectEnabled("advanced_ml"),
        },
        {
          id: "sql",
          label: "SQL",
          icon: <Database className="h-4 w-4" />,
          hidden: !isSubjectEnabled("sql"),
        },
        {
          id: "english",
          label: "English Speaking",
          icon: <MessageSquare className="h-4 w-4" />,
          hidden: !isSubjectEnabled("english"),
        },
      ],
    },
    {
      title: "Records",
      items: [
        { id: "analytics", label: "Analytics", icon: <BarChart3 className="h-4 w-4" /> },
        { id: "history", label: "History", icon: <History className="h-4 w-4" /> },
        { id: "settings", label: "Settings", icon: <Settings className="h-4 w-4" /> },
      ],
    },
  ];

  const handleNav = (id: NavPage) => {
    onSelectPage(id);
    onCloseMobile();
  };

  const content = (
    <div className="flex h-full flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-surface)]">
      {/* Header */}
      <div className="flex h-14 items-center justify-between border-b border-[var(--border-subtle)] px-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-600 text-white">
            <BookOpen className="h-3.5 w-3.5" />
          </div>
          <div>
            <div className="text-sm font-semibold leading-none text-[var(--text-primary)]">
              Tracker
            </div>
            <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
              Sem 4 Study Log
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          className="rounded-md p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] lg:hidden"
          aria-label="Close sidebar"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {navGroups.map((group) => {
          const visibleItems = group.items.filter((item) => !item.hidden);
          if (visibleItems.length === 0) return null;
          return (
            <div key={group.title}>
              <div className="mb-1.5 px-2.5 text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                {group.title}
              </div>
              <div className="space-y-0.5">
                {visibleItems.map((item) => {
                  const isActive = activePage === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleNav(item.id)}
                      className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-[13px] font-medium transition ${
                        isActive
                          ? "bg-[var(--bg-subtle)] text-[var(--text-primary)] shadow-[inset_2px_0_0_0_#6366f1]"
                          : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <span className={isActive ? "text-indigo-500" : "text-[var(--text-muted)]"}>
                          {item.icon}
                        </span>
                        {item.label}
                      </span>
                      {item.badge !== undefined && item.badge > 0 && (
                        <span className="rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      {/* Active Timer Mini-Card */}
      {activeOrPausedTimer && (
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
              {activeOrPausedTimer.status === "running" ? "Active Timer" : "Paused Timer"}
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

      {/* Footer theme switch */}
      <div className="border-t border-[var(--border-subtle)] p-3">
        <button
          type="button"
          onClick={toggleTheme}
          className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium text-[var(--text-secondary)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
        >
          <span className="flex items-center gap-2">
            {settings?.theme === "light" ? (
              <Sun className="h-3.5 w-3.5 text-amber-500" />
            ) : (
              <Moon className="h-3.5 w-3.5 text-indigo-400" />
            )}
            {settings?.theme === "light" ? "Light Mode" : "Dark Mode"}
          </span>
          <span className="text-[11px] text-[var(--text-muted)]">Switch</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop fixed sidebar */}
      <aside className="hidden w-60 shrink-0 lg:block">{content}</aside>

      {/* Mobile slide-over */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div className="fixed inset-0 bg-black/50" onClick={onCloseMobile} />
          <div className="relative z-10 w-64 max-w-[80vw]">{content}</div>
        </div>
      )}
    </>
  );
};
