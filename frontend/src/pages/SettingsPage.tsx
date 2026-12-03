import React, { useEffect, useState } from "react";
import {
  Bell,
  Code2,
  Download,
  FileText,
  HardDrive,
  Plus,
  RotateCcw,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  Target,
  Trash2,
  Upload,
  UserCheck,
  X,
} from "lucide-react";
import { api } from "../api";
import { PageHeader } from "../components/ui/Feedback";
import { SubjectIconBadge } from "../components/ui/SubjectMeta";
import { useStudy } from "../context/StudyContext";
import type { BackupListResponse, SubjectConfig, ThemeMode, UploadedFileItem } from "../types";

const DEFAULT_REVISION_TOPICS = [
  "Arrays",
  "Strings",
  "Binary Search",
  "Sorting",
  "Recursion",
  "Linked Lists",
  "Stack",
  "Queue",
  "Trees",
  "Binary Search Trees",
  "Graphs",
  "Dynamic Programming",
  "Greedy",
  "Heaps",
  "Hashing",
  "Sliding Window",
  "Two Pointers",
  "Backtracking",
];

export const SettingsPage: React.FC = () => {
  const { settings, refreshAll } = useStudy();

  const [userName, setUserName] = useState("Aman");
  const [semesterDate, setSemesterDate] = useState("");
  const [autoSyncTarget, setAutoSyncTarget] = useState(true);
  const [dailyTargetMin, setDailyTargetMin] = useState(405);
  const [dsaNewQMin, setDsaNewQMin] = useState(25);
  const [dsaRevisionMin, setDsaRevisionMin] = useState(50);
  const [streakMin, setStreakMin] = useState(60);
  const [consistencyMin, setConsistencyMin] = useState(60);
  const [scoreMin, setScoreMin] = useState(60);
  const [backupsData, setBackupsData] = useState<BackupListResponse | null>(null);
  const [creatingBackup, setCreatingBackup] = useState(false);
  const [restoreTarget, setRestoreTarget] = useState<string | null>(null);
  const [restoreConfirmInput, setRestoreConfirmInput] = useState("");
  const [files, setFiles] = useState<UploadedFileItem[]>([]);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [fileNotes, setFileNotes] = useState("");
  const [theme, setTheme] = useState<ThemeMode>("dark");
  const [reminderEnabled, setReminderEnabled] = useState(false);
  const [reminderTime, setReminderTime] = useState("20:00");
  const [sqlAutoDisable, setSqlAutoDisable] = useState(true);
  const [subjects, setSubjects] = useState<SubjectConfig[]>([]);
  const [topics, setTopics] = useState<string[]>([]);
  const [newTopic, setNewTopic] = useState("");

  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [showResetBox, setShowResetBox] = useState(false);
  const [resetConfirmInput, setResetConfirmInput] = useState("");
  const [resetting, setResetting] = useState(false);

  const loadBackups = async () => {
    try {
      const res = await api.getBackups();
      setBackupsData(res);
    } catch {
      // ignore
    }
  };

  const loadFiles = async () => {
    try {
      const res = await api.listFiles();
      setFiles(res.files);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadBackups();
    loadFiles();
  }, []);

  useEffect(() => {
    if (!settings) return;
    setUserName(settings.user_name);
    setSemesterDate(settings.semester_start_date || "");
    setAutoSyncTarget(settings.auto_sync_daily_target);
    setDailyTargetMin(settings.daily_target_minutes);
    setDsaNewQMin(settings.dsa_new_question_minutes);
    setDsaRevisionMin(settings.dsa_revision_minutes);
    setStreakMin(settings.streak_min_minutes);
    setConsistencyMin(settings.weekly_consistency_min_minutes);
    setScoreMin(settings.score_min_minutes);
    setTheme(settings.theme);
    setReminderEnabled(settings.daily_reminder_enabled);
    setReminderTime(settings.daily_reminder_time);
    setSqlAutoDisable(settings.sql_auto_disable_after_10_days);
    setSubjects(settings.subjects);
    setTopics(settings.revision_topics);
  }, [settings]);

  const handleSubjectChange = (
    key: string,
    patch: Partial<Pick<SubjectConfig, "enabled" | "daily_target_minutes">>
  ) => {
    setSubjects((prev) =>
      prev.map((s) => (s.key === key ? { ...s, ...patch } : s))
    );
  };

  const handleAddTopic = () => {
    const trimmed = newTopic.trim();
    if (!trimmed) return;
    if (topics.some((t) => t.toLowerCase() === trimmed.toLowerCase())) {
      setNewTopic("");
      return;
    }
    setTopics((prev) => [...prev, trimmed]);
    setNewTopic("");
  };

  const handleRemoveTopic = (topic: string) => {
    if (topics.length <= 1) return;
    setTopics((prev) => prev.filter((t) => t !== topic));
  };

  const handleEnableReminder = async (checked: boolean) => {
    setReminderEnabled(checked);
    if (checked && "Notification" in window && Notification.permission === "default") {
      try {
        await Notification.requestPermission();
      } catch {
        // ignore permission failure
      }
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const subjectMap: Record<string, { daily_target_minutes: number; enabled: boolean }> = {};
      for (const s of subjects) {
        subjectMap[s.key] = {
          daily_target_minutes: Number(s.daily_target_minutes) || 0,
          enabled: s.enabled,
        };
      }

      await api.updateSettings({
        user_name: userName.trim() || "Aman",
        semester_start_date: semesterDate || null,
        clear_semester_start_date: !semesterDate,
        auto_sync_daily_target: autoSyncTarget,
        daily_target_minutes: Number(dailyTargetMin) || 405,
        dsa_new_question_minutes: Number(dsaNewQMin) || 25,
        dsa_revision_minutes: Number(dsaRevisionMin) || 50,
        streak_min_minutes: Number(streakMin) || 60,
        weekly_consistency_min_minutes: Number(consistencyMin) || 60,
        score_min_minutes: Number(scoreMin) || 60,
        theme,
        daily_reminder_enabled: reminderEnabled,
        daily_reminder_time: reminderTime,
        sql_auto_disable_after_10_days: sqlAutoDisable,
        subjects: subjectMap,
        revision_topics: topics,
      });

      await refreshAll();
      setStatusMsg("Settings saved successfully.");
      setTimeout(() => setStatusMsg(null), 2500);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to save settings");
    } finally {
      setSaving(false);
    }
  };

  const handleResetAll = async () => {
    if (resetConfirmInput.trim() !== "RESET") {
      setErrorMsg("Type RESET in capital letters to confirm data reset.");
      return;
    }
    setResetting(true);
    setErrorMsg(null);
    try {
      await api.resetAllData("RESET");
      setShowResetBox(false);
      setResetConfirmInput("");
      await refreshAll();
      setStatusMsg("All study data has been reset to defaults.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to reset data");
    } finally {
      setResetting(false);
    }
  };

  if (!settings) return null;

  const computedSum = subjects
    .filter((s) => s.enabled)
    .reduce((sum, s) => sum + (Number(s.daily_target_minutes) || 0), 0);

  return (
    <form onSubmit={handleSave} className="max-w-4xl space-y-6">
      <PageHeader
        eyebrow="Workspace Preferences"
        icon={
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-indigo-500/20 bg-indigo-500/10 text-indigo-500">
            <SlidersHorizontal className="h-5 w-5" />
          </div>
        }
        title="Settings"
        description="Configure Semester 4 date, study targets, subjects, DSA revision topics, and data exports."
        actions={
          <button
            type="submit"
            disabled={saving}
            className="btn-press inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-medium text-white shadow-xs transition hover:bg-indigo-500 disabled:opacity-60"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? "Saving..." : "Save Settings"}
          </button>
        }
      />

      {statusMsg && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs font-medium text-rose-500">
          {errorMsg}
        </div>
      )}

      {/* General & Semester Countdown */}
      <section className="tracker-card p-5 space-y-4">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-indigo-500/20 bg-indigo-500/10 text-indigo-500">
            <UserCheck className="h-4 w-4" />
          </span>
          <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
            General &amp; Semester Countdown
          </h2>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
              Your Name (Greeting)
            </label>
            <input
              type="text"
              value={userName}
              onChange={(e) => setUserName(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
              4th Semester Starting Date
            </label>
            <div className="flex gap-2">
              <input
                type="date"
                value={semesterDate}
                onChange={(e) => setSemesterDate(e.target.value)}
                className="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-indigo-500 focus:outline-none"
              />
              {semesterDate && (
                <button
                  type="button"
                  onClick={() => setSemesterDate("")}
                  className="btn-press rounded-xl border border-[var(--border-subtle)] px-3 text-xs text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
              Appearance
            </label>
            <select
              value={theme}
              onChange={(e) => setTheme(e.target.value as ThemeMode)}
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-indigo-500 focus:outline-none"
            >
              <option value="dark">Dark Mode</option>
              <option value="light">Light Mode</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
              Timezone
            </label>
            <input
              type="text"
              value={settings.timezone}
              disabled
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 text-xs text-[var(--text-muted)]"
            />
          </div>
        </div>
      </section>

      {/* Targets & Subjects */}
      <section className="tracker-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-500/20 bg-emerald-500/10 text-emerald-500">
              <Target className="h-4 w-4" />
            </span>
            <div>
              <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                Daily Study Targets &amp; Subjects
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Default schedule totals 405 minutes (6 hours 45 minutes) with SQL active.
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/55 p-3.5">
            <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[var(--text-primary)]">
              <input
                type="checkbox"
                checked={autoSyncTarget}
                onChange={(e) => setAutoSyncTarget(e.target.checked)}
                className="rounded border-[var(--border-strong)]"
              />
              Auto-calculate daily target from enabled subjects ({computedSum}m)
            </label>
            {!autoSyncTarget && (
              <div className="mt-2.5">
                <label className="mb-1 block text-[11px] text-[var(--text-muted)]">
                  Custom Daily Target (minutes)
                </label>
                <input
                  type="number"
                  min={15}
                  max={1440}
                  value={dailyTargetMin}
                  onChange={(e) => setDailyTargetMin(Number(e.target.value))}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                />
              </div>
            )}
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/55 p-3.5 space-y-2.5">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[var(--text-primary)]">
                  Streak Min (min)
                </label>
                <input
                  type="number"
                  min={1}
                  max={720}
                  value={streakMin}
                  onChange={(e) => setStreakMin(Number(e.target.value))}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[var(--text-primary)]">
                  Consistency Min (min)
                </label>
                <input
                  type="number"
                  min={1}
                  max={720}
                  value={consistencyMin}
                  onChange={(e) => setConsistencyMin(Number(e.target.value))}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[var(--text-primary)]">
                  DSA New Q (min)
                </label>
                <input
                  type="number"
                  min={5}
                  max={240}
                  value={dsaNewQMin}
                  onChange={(e) => setDsaNewQMin(Number(e.target.value))}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[var(--text-primary)]">
                  DSA Revision (min)
                </label>
                <input
                  type="number"
                  min={5}
                  max={240}
                  value={dsaRevisionMin}
                  onChange={(e) => setDsaRevisionMin(Number(e.target.value))}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[var(--text-primary)]">
                  Score Min (min)
                </label>
                <input
                  type="number"
                  min={1}
                  max={720}
                  value={scoreMin}
                  onChange={(e) => setScoreMin(Number(e.target.value))}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                />
              </div>
            </div>
          </div>
        </div>

        <div className="divide-y divide-[var(--border-subtle)] overflow-hidden rounded-xl border border-[var(--border-subtle)]">
          {subjects.map((subj) => (
            <div
              key={subj.key}
              className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-[var(--bg-hover)]/35"
            >
              <label className="flex cursor-pointer items-center gap-2.5">
                <input
                  type="checkbox"
                  checked={subj.enabled}
                  onChange={(e) =>
                    handleSubjectChange(subj.key, { enabled: e.target.checked })
                  }
                />
                <SubjectIconBadge subjectKey={subj.key} size="sm" />
                <span className="text-xs font-medium text-[var(--text-primary)]">
                  {subj.name}
                </span>
              </label>

              <div className="flex items-center gap-2">
                <span className="text-[11px] text-[var(--text-muted)]">Target (min):</span>
                <input
                  type="number"
                  min={0}
                  max={720}
                  value={subj.daily_target_minutes}
                  onChange={(e) =>
                    handleSubjectChange(subj.key, {
                      daily_target_minutes: Number(e.target.value),
                    })
                  }
                  className="font-mono-tabular w-20 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-1 text-xs text-[var(--text-primary)]"
                />
              </div>
            </div>
          ))}
        </div>

        <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--text-secondary)]">
          <input
            type="checkbox"
            checked={sqlAutoDisable}
            onChange={(e) => setSqlAutoDisable(e.target.checked)}
          />
          Automatically stop making SQL a compulsory daily task after Semester 4 starts (8 January 2027)
        </label>
      </section>

      {/* DSA Revision Topic List */}
      <section className="tracker-card p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-indigo-500/20 bg-indigo-500/10 text-indigo-500">
              <Code2 className="h-4 w-4" />
            </span>
            <div>
              <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                DSA Random Revision Topics
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                One random topic per day is picked from this list.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setTopics(DEFAULT_REVISION_TOPICS)}
            className="btn-press inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] px-3 py-1.5 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
          >
            <RotateCcw className="h-3 w-3" />
            Restore Defaults
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {topics.map((topic) => (
            <span
              key={topic}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/75 px-2.5 py-1 text-xs text-[var(--text-primary)]"
            >
              {topic}
              {topics.length > 1 && (
                <button
                  type="button"
                  onClick={() => handleRemoveTopic(topic)}
                  className="text-[var(--text-muted)] hover:text-rose-500"
                  aria-label={`Remove ${topic}`}
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </span>
          ))}
        </div>

        <div className="flex gap-2">
          <input
            type="text"
            value={newTopic}
            onChange={(e) => setNewTopic(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleAddTopic();
              }
            }}
            placeholder="Add a DSA topic (e.g. Tries, Bit Manipulation)"
            className="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-indigo-500 focus:outline-none"
          />
          <button
            type="button"
            onClick={handleAddTopic}
            className="btn-press inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Topic
          </button>
        </div>
      </section>

      {/* Daily Reminder */}
      <section className="tracker-card p-5 space-y-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-amber-500/20 bg-amber-500/10 text-amber-500">
            <Bell className="h-4 w-4" />
          </span>
          <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
            Daily Reminder
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--text-primary)]">
            <input
              type="checkbox"
              checked={reminderEnabled}
              onChange={(e) => handleEnableReminder(e.target.checked)}
            />
            Enable daily study reminder
          </label>
          <input
            type="time"
            value={reminderTime}
            disabled={!reminderEnabled}
            onChange={(e) => setReminderTime(e.target.value)}
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] disabled:opacity-50"
          />
        </div>
      </section>

      {/* Export & Reset */}
      <section className="tracker-card p-5 space-y-4">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-sky-500/20 bg-sky-500/10 text-sky-500">
            <ShieldCheck className="h-4 w-4" />
          </span>
          <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
            Data Export &amp; Safety
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => api.downloadExport("csv", "tracker_study_history.csv")}
            className="btn-press inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
          >
            <Download className="h-3.5 w-3.5" />
            Export Study History (CSV)
          </button>

          <button
            type="button"
            onClick={() => api.downloadExport("json", "tracker_study_history.json")}
            className="btn-press inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
          >
            <Download className="h-3.5 w-3.5" />
            Export Full Backup (JSON)
          </button>

          <button
            type="button"
            onClick={() => api.downloadExport("coins_csv", "tracker_coin_history.csv")}
            className="btn-press inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
          >
            <Download className="h-3.5 w-3.5" />
            Coin History (CSV)
          </button>

          <button
            type="button"
            onClick={() => api.downloadExport("journal_json", "tracker_journal_entries.json")}
            className="btn-press inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
          >
            <Download className="h-3.5 w-3.5" />
            Journal Entries (JSON)
          </button>

          <button
            type="button"
            onClick={() => api.downloadExport("analytics_json", "tracker_analytics.json")}
            className="btn-press inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
          >
            <Download className="h-3.5 w-3.5" />
            Analytics (JSON)
          </button>
        </div>

        {/* Automatic & Manual Database Backups */}
        <div className="border-t border-[var(--border-subtle)] pt-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                <HardDrive className="h-3.5 w-3.5 text-indigo-500" />
                Database Backups &amp; Restore
              </h3>
              <p className="text-[11px] text-[var(--text-muted)]">
                Automatic daily backups and manual snapshots stored in{" "}
                <code>{backupsData?.backup_dir || "backend/backups"}</code>. Restoring saves a pre-restore copy first.
              </p>
            </div>
            <button
              type="button"
              disabled={creatingBackup}
              onClick={async () => {
                setCreatingBackup(true);
                try {
                  await api.createBackup();
                  await loadBackups();
                  setStatusMsg("Manual database backup created.");
                } finally {
                  setCreatingBackup(false);
                }
              }}
              className="btn-press inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-60"
            >
              <Plus className="h-3.5 w-3.5" />
              {creatingBackup ? "Backing up..." : "Create Manual Backup"}
            </button>
          </div>

          {backupsData && backupsData.backups.length > 0 && (
            <div className="max-h-48 divide-y divide-[var(--border-subtle)] overflow-y-auto rounded-xl border border-[var(--border-subtle)]">
              {backupsData.backups.map((b) => (
                <div
                  key={b.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
                >
                  <div>
                    <span className="font-mono-tabular font-medium text-[var(--text-primary)]">
                      {b.filename}
                    </span>
                    <span className="ml-2 rounded-md bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] uppercase text-[var(--text-muted)]">
                      {b.backup_type}
                    </span>
                    <span className="ml-2 text-[11px] text-[var(--text-muted)]">
                      {(b.size_bytes / 1024).toFixed(1)} KB
                      {b.storage_provider ? ` · ${b.storage_provider}` : ""}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => api.downloadBackup(b.filename)}
                      className="btn-press inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                    >
                      <Download className="h-3 w-3" />
                      Download
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRestoreTarget(b.filename);
                        setRestoreConfirmInput("");
                      }}
                      className="btn-press inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                    >
                      <Upload className="h-3 w-3" />
                      Restore
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {restoreTarget && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 space-y-2">
              <div className="text-xs font-medium text-amber-600 dark:text-amber-400">
                Restore database from <code>{restoreTarget}</code>? A pre-restore safety backup will be created automatically. Type <code>RESTORE</code> to confirm.
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={restoreConfirmInput}
                  onChange={(e) => setRestoreConfirmInput(e.target.value)}
                  placeholder="Type RESTORE"
                  className="rounded-lg border border-amber-500/30 bg-[var(--bg-surface)] px-3 py-1 text-xs text-[var(--text-primary)]"
                />
                <button
                  type="button"
                  onClick={async () => {
                    if (restoreConfirmInput.trim() !== "RESTORE") {
                      setErrorMsg("Type RESTORE in capital letters to confirm backup restore.");
                      return;
                    }
                    await api.restoreBackup(restoreTarget, "RESTORE");
                    setRestoreTarget(null);
                    setRestoreConfirmInput("");
                    await Promise.all([refreshAll(), loadBackups()]);
                    setStatusMsg("Database restored from backup.");
                  }}
                  className="btn-press rounded-lg bg-amber-600 px-3 py-1 text-xs font-medium text-white hover:bg-amber-500"
                >
                  Confirm Restore
                </button>
                <button
                  type="button"
                  onClick={() => setRestoreTarget(null)}
                  className="btn-press rounded-lg border border-[var(--border-subtle)] px-3 py-1 text-xs text-[var(--text-secondary)]"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Private Cloud Study Attachments */}
        <div className="border-t border-[var(--border-subtle)] pt-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                <FileText className="h-3.5 w-3.5 text-indigo-500" />
                Study Attachments
              </h3>
              <p className="text-[11px] text-[var(--text-muted)]">
                Allowed: PNG, JPEG, WEBP, PDF, TXT, MD (max 10 MB). Stored via configured persistent cloud object storage with SHA-256 verification.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={fileNotes}
              onChange={(e) => setFileNotes(e.target.value)}
              placeholder="Optional note for attachment..."
              className="min-w-[180px] flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-1.5 text-xs text-[var(--text-primary)]"
            />
            <label className="btn-press inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]">
              <Upload className="h-3.5 w-3.5" />
              {uploadingFile ? "Uploading..." : "Upload File"}
              <input
                type="file"
                accept=".png,.jpg,.jpeg,.webp,.pdf,.txt,.md"
                disabled={uploadingFile}
                className="hidden"
                onChange={async (e) => {
                  const chosen = e.target.files?.[0];
                  e.target.value = "";
                  if (!chosen) return;
                  setUploadingFile(true);
                  setErrorMsg(null);
                  try {
                    await api.uploadFile(chosen, "attachment", fileNotes);
                    setFileNotes("");
                    await loadFiles();
                    setStatusMsg(`Uploaded "${chosen.name}".`);
                  } catch (err) {
                    setErrorMsg(err instanceof Error ? err.message : "File upload failed.");
                  } finally {
                    setUploadingFile(false);
                  }
                }}
              />
            </label>
          </div>

          {files.length > 0 && (
            <div className="max-h-44 divide-y divide-[var(--border-subtle)] overflow-y-auto rounded-xl border border-[var(--border-subtle)]">
              {files.map((f) => (
                <div
                  key={f.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
                >
                  <div>
                    <span className="font-medium text-[var(--text-primary)]">
                      {f.original_filename}
                    </span>
                    <span className="ml-2 rounded-md bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] uppercase text-[var(--text-muted)]">
                      {f.storage_provider}
                    </span>
                    <span className="ml-2 text-[11px] text-[var(--text-muted)]">
                      {(f.size_bytes / 1024).toFixed(1)} KB
                    </span>
                    {f.notes && (
                      <div className="text-[11px] text-[var(--text-secondary)]">{f.notes}</div>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => api.downloadFile(f.id, f.original_filename)}
                      className="btn-press inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2 py-1 text-[11px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                    >
                      <Download className="h-3 w-3" />
                      Download
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await api.deleteFile(f.id);
                        await loadFiles();
                      }}
                      className="btn-press rounded-lg border border-rose-500/30 p-1 text-rose-500 hover:bg-rose-500/10"
                      aria-label="Delete file"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="border-t border-[var(--border-subtle)] pt-4">
          {!showResetBox ? (
            <button
              type="button"
              onClick={() => setShowResetBox(true)}
              className="btn-press inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs font-medium text-rose-500 transition hover:bg-rose-500/20"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Reset All Study Data
            </button>
          ) : (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/5 p-4 space-y-3">
              <div className="text-xs font-medium text-rose-500">
                This permanently deletes all tasks, timers, study sessions, backlog, and history.
                Type <code>RESET</code> to confirm.
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={resetConfirmInput}
                  onChange={(e) => setResetConfirmInput(e.target.value)}
                  placeholder="Type RESET"
                  className="rounded-lg border border-rose-500/30 bg-[var(--bg-surface)] px-3 py-1.5 text-xs text-[var(--text-primary)] focus:outline-none"
                />
                <button
                  type="button"
                  disabled={resetting}
                  onClick={handleResetAll}
                  className="btn-press rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-500 disabled:opacity-60"
                >
                  {resetting ? "Resetting..." : "Confirm Permanent Reset"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowResetBox(false);
                    setResetConfirmInput("");
                  }}
                  className="btn-press rounded-lg border border-[var(--border-subtle)] px-3 py-1.5 text-xs text-[var(--text-secondary)]"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
    </form>
  );
};
