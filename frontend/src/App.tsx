import React, { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Bell,
  Check,
  CheckCircle2,
  Cloud,
  Coins,
  Command,
  HelpCircle,
  LogOut,
  Menu,
  Moon,
  RefreshCw,
  Settings,
  Sun,
  WifiOff,
  X,
} from "lucide-react";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { StudyProvider, useStudy } from "./context/StudyContext";
import { LoginPage } from "./components/LoginPage";
import { Sidebar } from "./components/Sidebar";
import { FocusModeOverlay } from "./components/FocusModeOverlay";
import { CommandPalette, ShortcutsHelpModal } from "./components/CommandPalette";
import { ExtraStudyModal } from "./components/ExtraStudyModal";
import { DashboardPage } from "./pages/DashboardPage";
import { ChecklistHubPage } from "./pages/ChecklistHubPage";
import { DsaPage } from "./pages/DsaPage";
import { DeepLearningPage } from "./pages/DeepLearningPage";
import { SimpleSubjectPage } from "./pages/SimpleSubjectPage";
import { BacklogPage } from "./pages/BacklogPage";
import { AnalyticsPage } from "./pages/AnalyticsPage";
import { HeatmapPage } from "./pages/HeatmapPage";
import { CalendarPage } from "./pages/CalendarPage";
import { HistoryPage } from "./pages/HistoryPage";
import { JournalPage } from "./pages/JournalPage";
import { PersonalBestPage } from "./pages/PersonalBestPage";
import { CoinHistoryPage } from "./pages/CoinHistoryPage";
import { SettingsPage } from "./pages/SettingsPage";
import type { NavPage } from "./types";

const PAGE_TITLES: Record<NavPage, string> = {
  dashboard: "Dashboard",
  checklist: "Daily Checklist",
  dsa: "DSA Tracker",
  deep_learning: "Deep Learning",
  advanced_ml: "Advanced ML",
  sql: "SQL Tracker",
  english: "English Speaking",
  backlog: "Backlog",
  analytics: "Analytics",
  heatmap: "Study Heatmap",
  calendar: "Calendar",
  history: "History",
  journal: "Study Journal",
  personal_best: "Personal Best",
  coins: "Coin History",
  settings: "Settings",
};

const AppShell: React.FC = () => {
  const { owner, logout } = useAuth();
  const {
    dayData,
    loading,
    error,
    syncState,
    isOnline,
    syncConflictNotice,
    dismissSyncConflict,
    syncNow,
    refreshAll,
    refreshDay,
    reminderBanner,
    dismissReminder,
    settings,
    toggleTheme,
  } = useStudy();
  const [activePage, setActivePage] = useState<NavPage>("dashboard");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [quickExtraOpen, setQuickExtraOpen] = useState(false);
  const [celebrationMsg, setCelebrationMsg] = useState<string | null>(null);

  const prevTargetMetRef = useRef<boolean | null>(null);
  const prevCoinsRef = useRef<number | null>(null);

  // Subtle celebration when daily target is newly reached or a new coin is earned
  useEffect(() => {
    if (!dayData) return;
    const targetMet = dayData.progress_percent >= 100;
    const coins = dayData.coin_summary?.total_coins ?? 0;

    if (prevTargetMetRef.current === false && targetMet) {
      setCelebrationMsg("Daily study target reached — great consistency today!");
    } else if (prevCoinsRef.current !== null && coins > prevCoinsRef.current) {
      const gained = coins - prevCoinsRef.current;
      setCelebrationMsg(`+${gained} ${gained === 1 ? "Coin" : "Coins"} earned from recorded study time!`);
    }

    prevTargetMetRef.current = targetMet;
    prevCoinsRef.current = coins;
  }, [dayData?.progress_percent, dayData?.coin_summary?.total_coins, dayData]);

  useEffect(() => {
    if (!celebrationMsg) return;
    const id = window.setTimeout(() => setCelebrationMsg(null), 5000);
    return () => window.clearTimeout(id);
  }, [celebrationMsg]);

  // Global keyboard shortcuts (Ctrl+K, E, T, ?)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
        return;
      }

      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);
      if (isTyping) return;

      if (e.key === "?") {
        e.preventDefault();
        setShortcutsOpen(true);
      } else if (e.key.toLowerCase() === "e" && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        setQuickExtraOpen(true);
      } else if (e.key.toLowerCase() === "t" && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        toggleTheme();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [toggleTheme]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-app)]">
        <div className="text-center space-y-3">
          <img
            src="/logo.png"
            alt="Tracker Logo"
            className="mx-auto h-14 w-auto rounded-lg bg-white/95 p-1 object-contain shadow-sm"
          />
          <div className="mx-auto h-5 w-5 animate-spin rounded-full border-2 border-indigo-500 border-t-transparent" />
          <p className="text-xs text-[var(--text-muted)]">Loading your study logbook...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-app)] p-4">
        <div className="max-w-md rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-center space-y-3">
          <img
            src="/logo.png"
            alt="Tracker Logo"
            className="mx-auto h-12 w-auto rounded-lg bg-white/95 p-1 object-contain"
          />
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Unable to connect to Tracker backend
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">{error}</p>
          <button
            type="button"
            onClick={refreshAll}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-500"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </button>
        </div>
      </div>
    );
  }

  const isLight = settings?.theme === "light";
  const displayName = owner?.username || settings?.user_name || "Aman";
  const totalCoins = dayData?.coin_summary?.total_coins ?? 0;

  return (
    <div className="flex min-h-screen bg-[var(--bg-app)] text-[var(--text-primary)]">
      <Sidebar
        activePage={activePage}
        onSelectPage={setActivePage}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Persistent Top Header */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-4 backdrop-blur-sm sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-md p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <img
              src="/logo.png"
              alt="Tracker Logo"
              className="h-7 w-auto rounded bg-white/95 p-0.5 object-contain lg:hidden"
            />
            <span className="text-xs font-medium text-[var(--text-muted)]">
              {PAGE_TITLES[activePage]}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {/* Live Save / Cloud Sync Indicator */}
            {syncState.status === "saving" && (
              <span
                className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-1 text-[11px] font-medium text-indigo-500"
                title="Saving changes to cloud database"
              >
                <RefreshCw className="h-3 w-3 animate-spin" />
                <span className="hidden sm:inline">Saving...</span>
              </span>
            )}
            {syncState.status === "saved" && (
              <span
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400"
                title="Synced with cloud database"
              >
                <Check className="h-3 w-3" />
                <span className="hidden md:inline">Saved</span>
              </span>
            )}
            {(syncState.status === "offline" || !isOnline) && (
              <button
                type="button"
                onClick={syncNow}
                className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-600 dark:text-amber-400"
                title="Offline — click to retry sync when connected"
              >
                <WifiOff className="h-3 w-3" />
                <span>
                  Offline{syncState.queuedCount > 0 ? ` (${syncState.queuedCount} queued)` : ""}
                </span>
              </button>
            )}
            {syncState.status === "error" && isOnline && (
              <button
                type="button"
                onClick={syncNow}
                className="inline-flex items-center gap-1 rounded-lg border border-red-500/40 bg-red-500/10 px-2.5 py-1 text-[11px] font-medium text-red-500"
                title={syncState.message || "Connection error — click to retry"}
              >
                <AlertTriangle className="h-3 w-3" />
                <span className="hidden sm:inline">Connection error</span>
              </button>
            )}
            {syncState.status === "idle" && isOnline && (
              <span
                className="hidden items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2 py-1 text-[11px] text-[var(--text-muted)] xl:inline-flex"
                title="Connected to private cloud database"
              >
                <Cloud className="h-3 w-3 text-emerald-500" />
                <span>Synced</span>
              </span>
            )}

            {/* Command Palette trigger */}
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="hidden items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--text-muted)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] md:inline-flex"
              title="Command Palette (Ctrl+K)"
            >
              <Command className="h-3 w-3" />
              <span>Quick Jump</span>
              <kbd className="rounded bg-[var(--bg-surface)] px-1 py-0.5 text-[10px]">Ctrl K</kbd>
            </button>

            {/* Prominent Coin Balance */}
            <button
              type="button"
              onClick={() => setActivePage("coins")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-xs font-semibold text-amber-600 transition hover:bg-amber-500/20 dark:text-amber-400"
              title={`${dayData?.coin_summary?.remaining_minutes_toward_next ?? 0}/60 min toward next coin — view Coin History`}
            >
              <Coins className="h-3.5 w-3.5" />
              <span className="font-mono-tabular">{totalCoins}</span>
              <span className="hidden sm:inline">{totalCoins === 1 ? "COIN" : "COINS"}</span>
            </button>

            {/* Theme Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
              title={isLight ? "Switch to Dark Mode (T)" : "Switch to Light Mode (T)"}
              aria-label="Toggle dark and light theme"
            >
              {isLight ? (
                <>
                  <Sun className="h-3.5 w-3.5 text-amber-500" />
                  <span className="hidden sm:inline">Light</span>
                </>
              ) : (
                <>
                  <Moon className="h-3.5 w-3.5 text-indigo-400" />
                  <span className="hidden sm:inline">Dark</span>
                </>
              )}
            </button>

            {/* Help Shortcuts & Settings Quick Access */}
            <button
              type="button"
              onClick={() => setShortcutsOpen(true)}
              className="hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] sm:inline-flex"
              title="Keyboard Shortcuts (?)"
              aria-label="Keyboard Shortcuts"
            >
              <HelpCircle className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setActivePage("settings")}
              className="hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] sm:inline-flex"
              title="Settings"
              aria-label="Settings"
            >
              <Settings className="h-3.5 w-3.5" />
            </button>

            {/* User Name Branding & Sign Out */}
            <div className="flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-1">
              <span className="flex h-5 w-5 items-center justify-center rounded-md bg-indigo-600 text-[11px] font-semibold text-white">
                {displayName.charAt(0).toUpperCase()}
              </span>
              <span className="hidden text-xs font-semibold tracking-tight text-[var(--text-primary)] sm:inline">
                {displayName}
              </span>
            </div>

            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition hover:border-red-500/40 hover:text-red-500"
              title="Sign Out"
              aria-label="Sign Out"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Sign Out</span>
            </button>
          </div>
        </header>

        {(!isOnline || syncState.queuedCount > 0) && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-500/30 bg-amber-500/10 px-4 py-2 text-xs text-amber-600 dark:text-amber-300">
            <span className="flex items-center gap-2">
              <WifiOff className="h-3.5 w-3.5 shrink-0" />
              {!isOnline
                ? "You are currently offline. Supported changes are queued safely and will sync automatically when online."
                : `${syncState.queuedCount} queued offline change(s) pending cloud sync.`}
            </span>
            {isOnline && (
              <button
                type="button"
                onClick={syncNow}
                className="rounded border border-amber-500/40 px-2.5 py-0.5 text-[11px] font-medium hover:bg-amber-500/20"
              >
                Sync Now
              </button>
            )}
          </div>
        )}

        {syncConflictNotice && (
          <div className="flex items-center justify-between gap-3 border-b border-red-500/30 bg-red-500/10 px-4 py-2 text-xs text-red-500">
            <span className="flex items-center gap-2">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              {syncConflictNotice}
            </span>
            <button
              type="button"
              onClick={dismissSyncConflict}
              className="rounded p-0.5 hover:bg-red-500/20"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {celebrationMsg && (
          <div className="flex items-center justify-between gap-3 border-b border-emerald-500/20 bg-emerald-500/10 px-4 py-2 text-xs font-medium text-emerald-600 dark:text-emerald-400">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              {celebrationMsg}
            </span>
            <button
              type="button"
              onClick={() => setCelebrationMsg(null)}
              className="rounded p-0.5 hover:bg-emerald-500/20"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {reminderBanner && (
          <div className="flex items-center justify-between gap-3 border-b border-indigo-500/20 bg-indigo-500/10 px-4 py-2.5 text-xs text-indigo-600 dark:text-indigo-300">
            <span className="flex items-center gap-2">
              <Bell className="h-3.5 w-3.5 shrink-0" />
              {reminderBanner}
            </span>
            <button
              type="button"
              onClick={dismissReminder}
              className="rounded p-0.5 hover:bg-indigo-500/20"
              aria-label="Dismiss reminder"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {activePage === "dashboard" && <DashboardPage onNavigate={setActivePage} />}
          {activePage === "checklist" && <ChecklistHubPage onNavigate={setActivePage} />}
          {activePage === "dsa" && <DsaPage />}
          {activePage === "deep_learning" && <DeepLearningPage />}
          {activePage === "advanced_ml" && <SimpleSubjectPage subjectKey="advanced_ml" />}
          {activePage === "sql" && <SimpleSubjectPage subjectKey="sql" />}
          {activePage === "english" && <SimpleSubjectPage subjectKey="english" />}
          {activePage === "backlog" && <BacklogPage />}
          {activePage === "analytics" && <AnalyticsPage />}
          {activePage === "heatmap" && <HeatmapPage />}
          {activePage === "calendar" && <CalendarPage />}
          {activePage === "history" && <HistoryPage />}
          {activePage === "journal" && <JournalPage />}
          {activePage === "personal_best" && <PersonalBestPage />}
          {activePage === "coins" && <CoinHistoryPage />}
          {activePage === "settings" && <SettingsPage />}
        </main>
      </div>

      <FocusModeOverlay />

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onNavigate={setActivePage}
        onToggleTheme={toggleTheme}
        onOpenExtraStudy={() => setQuickExtraOpen(true)}
        onOpenShortcutsHelp={() => setShortcutsOpen(true)}
      />

      <ShortcutsHelpModal
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
      />

      {dayData && (
        <ExtraStudyModal
          open={quickExtraOpen}
          defaultDate={dayData.today}
          onClose={() => setQuickExtraOpen(false)}
          onSaved={refreshDay}
        />
      )}
    </div>
  );
};

const AuthGate: React.FC = () => {
  const { authenticated, loading } = useAuth();

  useEffect(() => {
    try {
      const cached = localStorage.getItem("tracker_theme");
      const root = document.documentElement;
      if (cached === "light") {
        root.classList.remove("dark");
        root.classList.add("light");
      } else {
        root.classList.add("dark");
        root.classList.remove("light");
      }
    } catch {
      // ignore
    }
  }, []);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-app)]">
        <div className="text-center space-y-3">
          <img
            src="/logo.png"
            alt="Tracker Logo"
            className="mx-auto h-14 w-auto rounded-lg bg-white/95 p-1 object-contain shadow-sm"
          />
          <div className="mx-auto h-5 w-5 animate-spin rounded-full border-2 border-indigo-500 border-t-transparent" />
          <p className="text-xs text-[var(--text-muted)]">Verifying private session...</p>
        </div>
      </div>
    );
  }

  if (!authenticated) {
    return <LoginPage />;
  }

  return (
    <StudyProvider>
      <AppShell />
    </StudyProvider>
  );
};

export function App() {
  return (
    <AuthProvider>
      <AuthGate />
    </AuthProvider>
  );
}

export default App;
