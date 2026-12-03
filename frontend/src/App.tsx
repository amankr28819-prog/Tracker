import React, { useState } from "react";
import { Bell, Menu, RefreshCw, X } from "lucide-react";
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

const AppShell: React.FC = () => {
  const { loading, error, refreshAll, reminderBanner, dismissReminder } = useStudy();
  const [activePage, setActivePage] = useState<NavPage>("dashboard");
  const [mobileOpen, setMobileOpen] = useState(false);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-app)]">
        <div className="text-center space-y-2">
          <div className="mx-auto h-6 w-6 animate-spin rounded-full border-2 border-indigo-500 border-t-transparent" />
          <p className="text-xs text-[var(--text-muted)]">Loading your study logbook...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-app)] p-4">
        <div className="max-w-md rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-center space-y-3">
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

  return (
    <div className="flex min-h-screen bg-[var(--bg-app)] text-[var(--text-primary)]">
      <Sidebar
        activePage={activePage}
        onSelectPage={setActivePage}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile header */}
        <header className="flex h-13 items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 lg:hidden">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="rounded-md p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="text-sm font-semibold text-[var(--text-primary)]">Tracker</span>
          <div className="w-8" />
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
