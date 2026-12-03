import React, { useState } from "react";
import { Bell, Menu, Moon, RefreshCw, Sun, X } from "lucide-react";
import { StudyProvider, useStudy } from "./context/StudyContext";
import { Sidebar, type NavPage } from "./components/Sidebar";
import { FocusModeOverlay } from "./components/FocusModeOverlay";
import { DashboardPage } from "./pages/DashboardPage";
import { DsaPage } from "./pages/DsaPage";
import { DeepLearningPage } from "./pages/DeepLearningPage";
import { SimpleSubjectPage } from "./pages/SimpleSubjectPage";
import { BacklogPage } from "./pages/BacklogPage";
import { AnalyticsPage } from "./pages/AnalyticsPage";
import { HistoryPage } from "./pages/HistoryPage";
import { SettingsPage } from "./pages/SettingsPage";

const PAGE_TITLES: Record<NavPage, string> = {
  dashboard: "Dashboard",
  dsa: "DSA Tracker",
  deep_learning: "Deep Learning",
  advanced_ml: "Advanced ML",
  sql: "SQL Tracker",
  english: "English Speaking",
  backlog: "Backlog",
  analytics: "Analytics",
  history: "History",
  settings: "Settings",
};

const AppShell: React.FC = () => {
  const { loading, error, refreshAll, reminderBanner, dismissReminder, settings, toggleTheme } =
    useStudy();
  const [activePage, setActivePage] = useState<NavPage>("dashboard");
  const [mobileOpen, setMobileOpen] = useState(false);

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
  const displayName = settings?.user_name || "Aman";

  return (
    <div className="flex min-h-screen bg-[var(--bg-app)] text-[var(--text-primary)]">
      <Sidebar
        activePage={activePage}
        onSelectPage={setActivePage}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Persistent Top Header across all pages (Desktop & Mobile) */}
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

          <div className="flex items-center gap-2.5">
            {/* Visible Dark / Light Mode Toggle directly in header */}
            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
              title={isLight ? "Switch to Dark Mode" : "Switch to Light Mode"}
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

            {/* User Name Branding in top-right */}
            <div className="flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-1">
              <span className="flex h-5 w-5 items-center justify-center rounded-md bg-indigo-600 text-[11px] font-semibold text-white">
                {displayName.charAt(0).toUpperCase()}
              </span>
              <span className="text-xs font-semibold tracking-tight text-[var(--text-primary)]">
                {displayName}
              </span>
            </div>
          </div>
        </header>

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
          {activePage === "dsa" && <DsaPage />}
          {activePage === "deep_learning" && <DeepLearningPage />}
          {activePage === "advanced_ml" && <SimpleSubjectPage subjectKey="advanced_ml" />}
          {activePage === "sql" && <SimpleSubjectPage subjectKey="sql" />}
          {activePage === "english" && <SimpleSubjectPage subjectKey="english" />}
          {activePage === "backlog" && <BacklogPage />}
          {activePage === "analytics" && <AnalyticsPage />}
          {activePage === "history" && <HistoryPage />}
          {activePage === "settings" && <SettingsPage />}
        </main>
      </div>

      <FocusModeOverlay />
    </div>
  );
};

export function App() {
  return (
    <StudyProvider>
      <AppShell />
    </StudyProvider>
  );
}

export default App;
