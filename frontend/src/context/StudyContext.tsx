import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { api, flushOfflineQueue, OfflineQueuedError, subscribeSyncState } from "../api";
import type {
  DailyTask,
  DayPayload,
  DsaDetails,
  SettingsPayload,
  SyncStatusState,
  ThemeMode,
  TimerConflictResponse,
  TimerState,
} from "../types";
import {
  formatDurationShort,
  formatHMS,
  getLiveTimerSeconds,
  getLocalDateStr,
  getLocalTimeHHMM,
} from "../utils/time";
import { ConfirmModal } from "../components/ConfirmModal";

interface PendingSwitch {
  targetTimerKey: string;
  action: "start" | "resume";
  activeLabel: string;
  activeElapsed: number;
}

interface PendingReset {
  timerKey: string;
  label: string;
  elapsed: number;
}

interface StudyContextValue {
  dayData: DayPayload | null;
  settings: SettingsPayload | null;
  loading: boolean;
  error: string | null;
  syncState: SyncStatusState;
  isOnline: boolean;
  syncConflictNotice: string | null;
  dismissSyncConflict: () => void;
  syncNow: () => Promise<void>;
  nowMs: number;
  liveChecklistSeconds: number;
  liveStopwatchSeconds: number;
  liveExtraSeconds: number;
  liveStudiedSeconds: number;
  liveLifetimeSeconds: number;
  liveRemainingSeconds: number;
  liveProgressPercent: number;
  liveSubjectSeconds: Record<string, number>;
  activeRunningTimer: TimerState | null;
  focusTimerKey: string | null;
  reminderBanner: string | null;
  dismissReminder: () => void;
  enterFocusMode: (timerKey: string) => void;
  exitFocusMode: () => void;
  refreshAll: () => Promise<void>;
  refreshDay: () => Promise<void>;
  toggleTheme: () => Promise<void>;
  updateTask: (taskId: number, payload: { status?: "pending" | "completed"; notes?: string }) => Promise<void>;
  requestTaskToggle: (task: DailyTask) => Promise<void>;
  updateDsaQuestion: (
    taskId: number,
    payload: Partial<Omit<DsaDetails, "id" | "task_id" | "date" | "is_revision">>
  ) => Promise<void>;
  regenerateRevisionTopic: () => Promise<void>;
  timerAction: (
    timerKey: string,
    action: "start" | "pause" | "resume" | "stop" | "reset",
    opts?: { completeTask?: boolean }
  ) => Promise<void>;
  getTimerByKey: (timerKey: string) => TimerState | undefined;
}

const StudyContext = createContext<StudyContextValue | null>(null);

export const StudyProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [dayData, setDayData] = useState<DayPayload | null>(null);
  const [settings, setSettings] = useState<SettingsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [syncState, setSyncState] = useState<SyncStatusState>({
    status: typeof navigator !== "undefined" && !navigator.onLine ? "offline" : "idle",
    queuedCount: 0,
    lastSavedAt: null,
  });
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== "undefined" ? navigator.onLine : true
  );
  const [syncConflictNotice, setSyncConflictNotice] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [focusTimerKey, setFocusTimerKey] = useState<string | null>(null);
  const [pendingSwitch, setPendingSwitch] = useState<PendingSwitch | null>(null);
  const [pendingReset, setPendingReset] = useState<PendingReset | null>(null);
  const [pendingUndoTask, setPendingUndoTask] = useState<DailyTask | null>(null);
  const [reminderBanner, setReminderBanner] = useState<string | null>(null);
  const lastNotifiedDateRef = useRef<string | null>(null);

  const applyThemeClass = useCallback((theme: ThemeMode) => {
    const root = document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
      root.classList.remove("light");
    } else {
      root.classList.remove("dark");
      root.classList.add("light");
    }
    try {
      localStorage.setItem("tracker_theme", theme);
    } catch {
      // ignore storage errors
    }
  }, []);

  const refreshDay = useCallback(async () => {
    const data = await api.getToday();
    setDayData(data);
  }, []);

  const refreshAll = useCallback(async () => {
    try {
      setError(null);
      const [dayRes, settingsRes] = await Promise.all([api.getToday(), api.getSettings()]);
      setDayData(dayRes);
      setSettings(settingsRes);
      applyThemeClass(settingsRes.theme);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load study data");
    } finally {
      setLoading(false);
    }
  }, [applyThemeClass]);

  useEffect(() => {
    try {
      const cached = localStorage.getItem("tracker_theme");
      if (cached === "light" || cached === "dark") {
        applyThemeClass(cached);
      }
    } catch {
      // ignore
    }
    refreshAll();
  }, [refreshAll, applyThemeClass]);

  const syncNow = useCallback(async () => {
    const res = await flushOfflineQueue();
    if (res.conflicts.length > 0) {
      setSyncConflictNotice(
        `Some offline changes conflicted with newer cloud data: ${res.conflicts.join("; ")}`
      );
    }
    await refreshAll();
  }, [refreshAll]);

  // Subscribe to API save/sync status + auto-sync when connection returns or tab wakes
  useEffect(() => {
    const unsub = subscribeSyncState(setSyncState);

    const handleOnline = async () => {
      setIsOnline(true);
      await syncNow();
    };
    const handleOffline = () => {
      setIsOnline(false);
    };
    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === "visible" && navigator.onLine) {
        flushOfflineQueue().then(() => refreshDay()).catch(() => {});
      }
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    window.addEventListener("focus", handleVisibilityOrFocus);
    document.addEventListener("visibilitychange", handleVisibilityOrFocus);

    // Periodic cross-device sync (every 60s when visible & online)
    const pollId = window.setInterval(() => {
      if (document.visibilityState === "visible" && navigator.onLine) {
        refreshDay().catch(() => {});
      }
    }, 60000);

    return () => {
      unsub();
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("focus", handleVisibilityOrFocus);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
      window.clearInterval(pollId);
    };
  }, [refreshDay, syncNow]);

  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const checkRolloverAndReminder = async () => {
      if (!dayData || !settings) return;
      const tz = settings.timezone || "Asia/Kolkata";
      const currentLocalDate = getLocalDateStr(tz);

      if (currentLocalDate !== dayData.today) {
        try {
          const fresh = await api.ensureDay();
          setDayData(fresh);
        } catch {
          // retry on next tick
        }
      }

      if (
        settings.daily_reminder_enabled &&
        settings.daily_reminder_time &&
        lastNotifiedDateRef.current !== currentLocalDate
      ) {
        const hhmm = getLocalTimeHHMM(tz);
        if (hhmm >= settings.daily_reminder_time) {
          lastNotifiedDateRef.current = currentLocalDate;
          const msg = `Daily study reminder (${settings.daily_reminder_time}): check your remaining targets for today.`;
          setReminderBanner(msg);
          if ("Notification" in window && Notification.permission === "granted") {
            try {
              new Notification("Tracker — Study Reminder", { body: msg });
            } catch {
              // ignore notification error
            }
          }
        }
      }
    };

    const id = window.setInterval(checkRolloverAndReminder, 15000);
    return () => window.clearInterval(id);
  }, [dayData, settings]);

  const toggleTheme = useCallback(async () => {
    const current = settings?.theme || "dark";
    const next: ThemeMode = current === "dark" ? "light" : "dark";
    applyThemeClass(next);
    try {
      const updated = await api.updateSettings({ theme: next });
      setSettings(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save theme");
    }
  }, [settings, applyThemeClass]);

  const updateTask = useCallback(
    async (taskId: number, payload: { status?: "pending" | "completed"; notes?: string }) => {
      try {
        await api.updateTask(taskId, payload);
        await refreshDay();
      } catch (err) {
        if (err instanceof OfflineQueuedError) {
          return;
        }
        throw err;
      }
    },
    [refreshDay]
  );

  const requestTaskToggle = useCallback(
    async (task: DailyTask) => {
      if (task.status === "completed") {
        setPendingUndoTask(task);
        return;
      }
      await updateTask(task.id, { status: "completed" });
    },
    [updateTask]
  );

  const updateDsaQuestion = useCallback(
    async (
      taskId: number,
      payload: Partial<Omit<DsaDetails, "id" | "task_id" | "date" | "is_revision">>
    ) => {
      try {
        const updatedQ = await api.updateDsaQuestion(taskId, payload);
        setDayData((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            tasks: prev.tasks.map((t) =>
              t.id === taskId ? { ...t, dsa_details: updatedQ } : t
            ),
          };
        });
      } catch (err) {
        if (err instanceof OfflineQueuedError) {
          return;
        }
        throw err;
      }
    },
    []
  );

  const regenerateRevisionTopic = useCallback(async () => {
    if (!dayData) return;
    const res = await api.regenerateRevisionTopic(dayData.date);
    setDayData((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        revision_topic: res.revision_topic,
        tasks: prev.tasks.map((t) =>
          t.task_type === "dsa_revision" && t.dsa_details
            ? { ...t, dsa_details: { ...t.dsa_details, topic: res.revision_topic } }
            : t
        ),
      };
    });
  }, [dayData]);

  const executeTimerAction = useCallback(
    async (
      timerKey: string,
      action: "start" | "pause" | "resume" | "stop" | "reset",
      body?: { force_switch?: boolean; discard_current?: boolean; complete_task?: boolean }
    ) => {
      const res = await api.timerAction(timerKey, action, body);
      if ("conflict" in res && res.conflict) {
        const conflictRes = res as TimerConflictResponse;
        setPendingSwitch({
          targetTimerKey: timerKey,
          action: action === "resume" ? "resume" : "start",
          activeLabel: conflictRes.active_timer.label,
          activeElapsed: conflictRes.active_timer.current_elapsed_seconds,
        });
        return;
      }
      await refreshDay();
    },
    [refreshDay]
  );

  const timerAction = useCallback(
    async (
      timerKey: string,
      action: "start" | "pause" | "resume" | "stop" | "reset",
      opts?: { completeTask?: boolean }
    ) => {
      if (action === "reset") {
        const timer = dayData?.timers.find((t) => t.timer_key === timerKey);
        const elapsed = timer ? getLiveTimerSeconds(timer, Date.now()) : 0;
        setPendingReset({
          timerKey,
          label: timer?.label || timerKey,
          elapsed,
        });
        return;
      }
      await executeTimerAction(timerKey, action, {
        complete_task: opts?.completeTask,
      });
    },
    [dayData, executeTimerAction]
  );

  const getTimerByKey = useCallback(
    (timerKey: string) => dayData?.timers.find((t) => t.timer_key === timerKey),
    [dayData]
  );

  const activeRunningTimer = useMemo(
    () => dayData?.timers.find((t) => t.status === "running") || null,
    [dayData]
  );

  const {
    liveChecklistSeconds,
    liveStopwatchSeconds,
    liveExtraSeconds,
    liveStudiedSeconds,
    liveLifetimeSeconds,
    liveSubjectSeconds,
    liveRemainingSeconds,
    liveProgressPercent,
  } = useMemo(() => {
    if (!dayData) {
      return {
        liveChecklistSeconds: 0,
        liveStopwatchSeconds: 0,
        liveExtraSeconds: 0,
        liveStudiedSeconds: 0,
        liveLifetimeSeconds: 0,
        liveSubjectSeconds: {},
        liveRemainingSeconds: 0,
        liveProgressPercent: 0,
      };
    }
    const nextSubj = { ...dayData.subject_seconds };
    let extraTotal = 0;

    for (const timer of dayData.timers) {
      if (timer.status === "running" && timer.started_at) {
        const liveVal = getLiveTimerSeconds(timer, nowMs);
        const diff = Math.max(0, liveVal - timer.current_elapsed_seconds);
        if (diff > 0) {
          extraTotal += diff;
          nextSubj[timer.subject_key] = (nextSubj[timer.subject_key] || 0) + diff;
        }
      }
    }

    const checklistSec = dayData.checklist_seconds;
    const stopwatchSec = dayData.stopwatch_seconds + extraTotal;
    const manualExtraSec = dayData.extra_seconds;
    const total = dayData.studied_seconds + extraTotal;
    const lifetime = dayData.lifetime_total_seconds + extraTotal;
    const targetSec = dayData.daily_target_minutes * 60;
    const remaining = Math.max(0, targetSec - total);
    const pct = targetSec > 0 ? Number(((total / targetSec) * 100).toFixed(1)) : 0;

    return {
      liveChecklistSeconds: checklistSec,
      liveStopwatchSeconds: stopwatchSec,
      liveExtraSeconds: manualExtraSec,
      liveStudiedSeconds: total,
      liveLifetimeSeconds: lifetime,
      liveSubjectSeconds: nextSubj,
      liveRemainingSeconds: remaining,
      liveProgressPercent: pct,
    };
  }, [dayData, nowMs]);

  return (
    <StudyContext.Provider
      value={{
        dayData,
        settings,
        loading,
        error,
        syncState,
        isOnline,
        syncConflictNotice,
        dismissSyncConflict: () => setSyncConflictNotice(null),
        syncNow,
        nowMs,
        liveChecklistSeconds,
        liveStopwatchSeconds,
        liveExtraSeconds,
        liveStudiedSeconds,
        liveLifetimeSeconds,
        liveRemainingSeconds,
        liveProgressPercent,
        liveSubjectSeconds,
        activeRunningTimer,
        focusTimerKey,
        reminderBanner,
        dismissReminder: () => setReminderBanner(null),
        enterFocusMode: (key: string) => setFocusTimerKey(key),
        exitFocusMode: () => setFocusTimerKey(null),
        refreshAll,
        refreshDay,
        toggleTheme,
        updateTask,
        requestTaskToggle,
        updateDsaQuestion,
        regenerateRevisionTopic,
        timerAction,
        getTimerByKey,
      }}
    >
      {children}

      <ConfirmModal
        open={Boolean(pendingSwitch)}
        title="Switch Active Stopwatch?"
        variant="warning"
        description={
          pendingSwitch
            ? `"${pendingSwitch.activeLabel}" is currently running (${formatHMS(pendingSwitch.activeElapsed)}). Pause it and switch to this stopwatch?`
            : ""
        }
        confirmLabel="Pause & Switch"
        cancelLabel="Keep Current"
        onConfirm={async () => {
          if (!pendingSwitch) return;
          const req = pendingSwitch;
          setPendingSwitch(null);
          await executeTimerAction(req.targetTimerKey, req.action, { force_switch: true });
        }}
        onCancel={() => setPendingSwitch(null)}
      />

      <ConfirmModal
        open={Boolean(pendingReset)}
        title="Reset Stopwatch?"
        variant="danger"
        description={
          pendingReset
            ? `Reset "${pendingReset.label}" (${formatHMS(pendingReset.elapsed)}) back to 00:00:00? You can save the elapsed time to today's log or discard it.`
            : ""
        }
        confirmLabel="Discard & Reset"
        secondaryLabel={pendingReset && pendingReset.elapsed > 0 ? "Save & Reset" : undefined}
        cancelLabel="Cancel"
        onConfirm={async () => {
          if (!pendingReset) return;
          const key = pendingReset.timerKey;
          setPendingReset(null);
          await executeTimerAction(key, "reset", { discard_current: true });
        }}
        onSecondary={async () => {
          if (!pendingReset) return;
          const key = pendingReset.timerKey;
          setPendingReset(null);
          await executeTimerAction(key, "reset", { discard_current: false });
        }}
        onCancel={() => setPendingReset(null)}
      />

      <ConfirmModal
        open={Boolean(pendingUndoTask)}
        title="Undo Task Completion?"
        variant="warning"
        description={
          pendingUndoTask
            ? `Undo "${pendingUndoTask.title}" (completed via ${
                pendingUndoTask.completion_mode === "stopwatch" ? "Stopwatch" : "Quick Completion"
              })? This will reverse ${formatDurationShort(
                pendingUndoTask.credited_seconds
              )} from today's and lifetime study time.`
            : ""
        }
        confirmLabel="Undo & Reverse Time"
        cancelLabel="Keep Completed"
        onConfirm={async () => {
          if (!pendingUndoTask) return;
          const taskId = pendingUndoTask.id;
          setPendingUndoTask(null);
          await updateTask(taskId, { status: "pending" });
        }}
        onCancel={() => setPendingUndoTask(null)}
      />
    </StudyContext.Provider>
  );
};

export function useStudy() {
  const ctx = useContext(StudyContext);
  if (!ctx) throw new Error("useStudy must be used within StudyProvider");
  return ctx;
}
