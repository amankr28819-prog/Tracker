import type {
  AnalyticsPayload,
  AnalyticsRangeType,
  AuthStatusResponse,
  BacklogItem,
  BackupListResponse,
  CoinSummaryPayload,
  ConsistencySummary,
  DailyTask,
  DayPayload,
  DlCourseEntry,
  DlCourseResponse,
  DsaDetails,
  DsaRevisionHistoryItem,
  ExtraStudySubject,
  HeatmapPayload,
  HistoryDaySummary,
  JournalEntry,
  LoginResponse,
  ManualStudyEntry,
  PersonalBestRecords,
  ScoreHistoryEntry,
  SemesterPeriodFilter,
  SettingsPayload,
  SyncStatusState,
  TimerConflictResponse,
  TimerSuccessResponse,
  UploadedFileItem,
} from "./types";

const RAW_API_URL = (import.meta.env.VITE_API_URL || "").trim().replace(/\/+$/, "");
const API_BASE = RAW_API_URL ? `${RAW_API_URL}/api` : "/api";

const OFFLINE_QUEUE_KEY = "tracker_offline_queue_v1";

export class OfflineQueuedError extends Error {
  constructor(message = "You are offline. Change queued and will sync when back online.") {
    super(message);
    this.name = "OfflineQueuedError";
  }
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

interface QueuedMutation {
  id: string;
  path: string;
  method: "POST" | "PUT" | "PATCH";
  body: string;
  idempotencyKey?: string;
  label: string;
  createdAt: string;
}

let csrfToken: string | null = null;
let unauthorizedHandler: (() => void) | null = null;

function readOfflineQueue(): QueuedMutation[] {
  try {
    const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeOfflineQueue(queue: QueuedMutation[]): void {
  try {
    localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(queue));
  } catch {
    // ignore storage quota errors
  }
}

let syncState: SyncStatusState = {
  status: typeof navigator !== "undefined" && !navigator.onLine ? "offline" : "idle",
  queuedCount: readOfflineQueue().length,
  lastSavedAt: null,
};

const syncListeners = new Set<(state: SyncStatusState) => void>();

function notifySync(patch: Partial<SyncStatusState>): void {
  syncState = { ...syncState, ...patch };
  for (const listener of syncListeners) {
    listener(syncState);
  }
}

export function subscribeSyncState(listener: (state: SyncStatusState) => void): () => void {
  syncListeners.add(listener);
  listener(syncState);
  return () => {
    syncListeners.delete(listener);
  };
}

export function getSyncState(): SyncStatusState {
  return syncState;
}

export function setCsrfToken(token: string | null): void {
  csrfToken = token;
}

export function setUnauthorizedHandler(fn: (() => void) | null): void {
  unauthorizedHandler = fn;
}

function makeIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `idemp_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

async function rawFetch(path: string, options?: RequestInit): Promise<Response> {
  const method = (options?.method || "GET").toUpperCase();
  const isMutation = method !== "GET" && method !== "HEAD" && method !== "OPTIONS";
  const isBodyFormData = typeof FormData !== "undefined" && options?.body instanceof FormData;

  const headers: Record<string, string> = {
    ...(isBodyFormData ? {} : { "Content-Type": "application/json" }),
    ...(options?.headers ? (options.headers as Record<string, string>) : {}),
  };

  if (isMutation && csrfToken) {
    headers["X-CSRF-Token"] = csrfToken;
  }

  return fetch(`${API_BASE}${path}`, {
    ...options,
    method,
    credentials: "include",
    headers,
  });
}

async function request<T>(
  path: string,
  options?: RequestInit & {
    queueOnOffline?: boolean;
    queueLabel?: string;
    idempotencyKey?: string;
    skipSyncIndicator?: boolean;
  }
): Promise<T> {
  const method = (options?.method || "GET").toUpperCase();
  const isMutation = method !== "GET" && method !== "HEAD" && method !== "OPTIONS";
  const trackSync = isMutation && !options?.skipSyncIndicator && !path.startsWith("/auth/");

  if (
    options?.queueOnOffline &&
    typeof navigator !== "undefined" &&
    !navigator.onLine &&
    typeof options.body === "string"
  ) {
    const queue = readOfflineQueue();
    queue.push({
      id: makeIdempotencyKey(),
      path,
      method: method as "POST" | "PUT" | "PATCH",
      body: options.body,
      idempotencyKey: options.idempotencyKey,
      label: options.queueLabel || path,
      createdAt: new Date().toISOString(),
    });
    writeOfflineQueue(queue);
    notifySync({
      status: "offline",
      queuedCount: queue.length,
      message: "Offline: change queued locally and will sync automatically when reconnected.",
    });
    throw new OfflineQueuedError();
  }

  if (trackSync) {
    notifySync({ status: "saving", message: undefined });
  }

  const maxAttempts = method === "GET" ? 2 : 1;
  let lastError: unknown = null;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      const headers: Record<string, string> = {
        ...(options?.headers ? (options.headers as Record<string, string>) : {}),
      };
      if (options?.idempotencyKey) {
        headers["Idempotency-Key"] = options.idempotencyKey;
      }

      const res = await rawFetch(path, { ...options, headers });

      if (res.status === 401) {
        if (!path.startsWith("/auth/")) {
          csrfToken = null;
          unauthorizedHandler?.();
        }
        let message = "Authentication required.";
        try {
          const data = await res.json();
          if (data?.detail) message = String(data.detail);
        } catch {
          // ignore
        }
        if (trackSync) {
          notifySync({ status: "error", message });
        }
        throw new ApiError(message, 401);
      }

      if (method === "GET" && (res.status === 502 || res.status === 503 || res.status === 504) && attempt + 1 < maxAttempts) {
        await sleep(350 * (attempt + 1));
        continue;
      }

      if (!res.ok) {
        let message = `Request failed (${res.status})`;
        try {
          const data = await res.json();
          if (data?.detail) {
            message = typeof data.detail === "string" ? data.detail : JSON.stringify(data.detail);
          }
        } catch {
          // ignore
        }
        if (trackSync) {
          notifySync({ status: "error", message });
        }
        throw new ApiError(message, res.status);
      }

      if (trackSync) {
        notifySync({
          status: "saved",
          lastSavedAt: Date.now(),
          message: undefined,
          queuedCount: readOfflineQueue().length,
        });
      } else if (syncState.status === "offline" && typeof navigator !== "undefined" && navigator.onLine) {
        notifySync({ status: "idle", queuedCount: readOfflineQueue().length, message: undefined });
      }

      return (await res.json()) as T;
    } catch (err) {
      lastError = err;
      const isNetworkFailure = err instanceof TypeError;
      if (isNetworkFailure && attempt + 1 < maxAttempts) {
        await sleep(350 * (attempt + 1));
        continue;
      }
      if (isNetworkFailure) {
        if (
          options?.queueOnOffline &&
          typeof options.body === "string"
        ) {
          const queue = readOfflineQueue();
          queue.push({
            id: makeIdempotencyKey(),
            path,
            method: method as "POST" | "PUT" | "PATCH",
            body: options.body,
            idempotencyKey: options.idempotencyKey,
            label: options.queueLabel || path,
            createdAt: new Date().toISOString(),
          });
          writeOfflineQueue(queue);
          notifySync({
            status: "offline",
            queuedCount: queue.length,
            message: "Connection lost. Change queued locally until online.",
          });
          throw new OfflineQueuedError();
        }
        notifySync({
          status: typeof navigator !== "undefined" && !navigator.onLine ? "offline" : "error",
          message: "Connection error — could not reach Tracker server.",
        });
      }
      throw err;
    }
  }

  throw lastError instanceof Error ? lastError : new Error("Request failed");
}

export async function flushOfflineQueue(): Promise<{ synced: number; conflicts: string[] }> {
  const queue = readOfflineQueue();
  if (queue.length === 0) {
    notifySync({
      status: typeof navigator !== "undefined" && !navigator.onLine ? "offline" : "idle",
      queuedCount: 0,
    });
    return { synced: 0, conflicts: [] };
  }
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    notifySync({ status: "offline", queuedCount: queue.length });
    return { synced: 0, conflicts: [] };
  }

  notifySync({ status: "saving", queuedCount: queue.length, message: "Syncing offline changes..." });
  const remaining: QueuedMutation[] = [];
  const conflicts: string[] = [];
  let synced = 0;

  for (let i = 0; i < queue.length; i++) {
    const item = queue[i];
    try {
      const headers: Record<string, string> = {};
      if (item.idempotencyKey) {
        headers["Idempotency-Key"] = item.idempotencyKey;
      }
      const res = await rawFetch(item.path, {
        method: item.method,
        body: item.body,
        headers,
      });
      if (res.status === 401) {
        remaining.push(...queue.slice(i));
        writeOfflineQueue(remaining);
        unauthorizedHandler?.();
        notifySync({ status: "error", queuedCount: remaining.length, message: "Session expired." });
        return { synced, conflicts };
      }
      if (res.status === 404 || res.status === 409 || res.status === 400) {
        let detail = `Conflict syncing "${item.label}"`;
        try {
          const data = await res.json();
          if (data?.detail) detail = `${item.label}: ${String(data.detail)}`;
        } catch {
          // ignore
        }
        conflicts.push(detail);
        continue;
      }
      if (!res.ok) {
        remaining.push(...queue.slice(i));
        writeOfflineQueue(remaining);
        notifySync({
          status: "error",
          queuedCount: remaining.length,
          message: "Failed to sync queued changes; will retry.",
        });
        return { synced, conflicts };
      }
      synced += 1;
    } catch {
      remaining.push(...queue.slice(i));
      writeOfflineQueue(remaining);
      notifySync({
        status: "offline",
        queuedCount: remaining.length,
        message: "Connection interrupted while syncing offline changes.",
      });
      return { synced, conflicts };
    }
  }

  writeOfflineQueue([]);
  notifySync({
    status: conflicts.length > 0 ? "error" : "saved",
    queuedCount: 0,
    lastSavedAt: Date.now(),
    message: conflicts.length > 0 ? conflicts[0] : undefined,
  });
  return { synced, conflicts };
}

export async function downloadWithAuth(path: string, fallbackFilename: string): Promise<void> {
  const res = await rawFetch(path, { method: "GET" });
  if (res.status === 401) {
    unauthorizedHandler?.();
    throw new Error("Session expired. Please sign in again.");
  }
  if (!res.ok) {
    let message = `Download failed (${res.status})`;
    try {
      const data = await res.json();
      if (data?.detail) message = String(data.detail);
    } catch {
      // ignore
    }
    throw new Error(message);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fallbackFilename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export const api = {
  // Authentication (Private Single Owner)
  getAuthStatus: () => request<AuthStatusResponse>("/auth/status", { skipSyncIndicator: true }),
  login: (identifier: string, password: string) =>
    request<LoginResponse>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ identifier, password }),
      skipSyncIndicator: true,
    }),
  setupOwner: (email: string, username: string, password: string) =>
    request<LoginResponse>("/auth/setup", {
      method: "POST",
      body: JSON.stringify({ email, username, password }),
      skipSyncIndicator: true,
    }),
  logout: () =>
    request<{ authenticated: boolean }>("/auth/logout", {
      method: "POST",
      skipSyncIndicator: true,
    }),

  // Study Core
  getToday: () => request<DayPayload>("/day/today"),
  ensureDay: () => request<DayPayload>("/day/ensure", { method: "POST" }),
  getDay: (dateStr: string) => request<DayPayload>(`/day/${dateStr}`),
  updateDayNotes: (dateStr: string, notes: string) =>
    request<DayPayload>(`/day/${dateStr}/notes`, {
      method: "PUT",
      body: JSON.stringify({ notes }),
      queueOnOffline: true,
      queueLabel: `Daily notes (${dateStr})`,
    }),
  regenerateRevisionTopic: (dateStr: string) =>
    request<{ date: string; revision_topic: string }>(
      `/day/${dateStr}/revision-topic/regenerate`,
      { method: "POST" }
    ),

  updateTask: (
    taskId: number,
    payload: { status?: "pending" | "completed"; notes?: string }
  ) =>
    request<DailyTask>(`/tasks/${taskId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
      queueOnOffline: true,
      queueLabel: `Task #${taskId} update`,
    }),

  updateDsaQuestion: (
    taskId: number,
    payload: Partial<Omit<DsaDetails, "id" | "task_id" | "date" | "is_revision">>
  ) =>
    request<DsaDetails>(`/dsa/questions/${taskId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
      queueOnOffline: true,
      queueLabel: `DSA question #${taskId}`,
    }),

  getDsaRevisionHistory: () =>
    request<{ items: DsaRevisionHistoryItem[] }>("/dsa/revision-history"),

  timerAction: (
    timerKey: string,
    action: "start" | "pause" | "resume" | "stop" | "reset",
    body?: { force_switch?: boolean; discard_current?: boolean; complete_task?: boolean }
  ) =>
    request<TimerConflictResponse | TimerSuccessResponse>(
      `/timers/${timerKey}/${action}`,
      {
        method: "POST",
        body: JSON.stringify(body || {}),
      }
    ),

  getBacklog: (
    status: "all" | "pending" | "completed" | "skipped" = "all",
    age: "all" | "today" | "1-3" | "4-7" | "gt7" = "all"
  ) => request<{ items: BacklogItem[] }>(`/backlog?status=${status}&age=${age}`),

  resolveBacklog: (
    itemId: number,
    action: "complete" | "skip" | "reopen",
    notes?: string
  ) =>
    request<BacklogItem>(`/backlog/${itemId}/${action}`, {
      method: "POST",
      body: JSON.stringify(notes !== undefined ? { notes } : {}),
    }),

  getExtraStudy: (date?: string) =>
    request<{ entries: ManualStudyEntry[] }>(
      date ? `/extra-study?date=${encodeURIComponent(date)}` : "/extra-study"
    ),

  addExtraStudy: (payload: {
    subject_key: ExtraStudySubject;
    duration_minutes: number;
    study_date?: string;
    description?: string;
    notes?: string;
  }) =>
    request<ManualStudyEntry>("/extra-study", {
      method: "POST",
      body: JSON.stringify(payload),
      idempotencyKey: makeIdempotencyKey(),
      queueOnOffline: true,
      queueLabel: `Extra study (${payload.duration_minutes}m)`,
    }),

  updateExtraStudy: (
    entryId: number,
    payload: Partial<{
      subject_key: ExtraStudySubject;
      duration_minutes: number;
      study_date: string;
      description: string;
      notes: string;
    }>
  ) =>
    request<ManualStudyEntry>(`/extra-study/${entryId}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  deleteExtraStudy: (entryId: number) =>
    request<{ deleted: boolean }>(`/extra-study/${entryId}`, {
      method: "DELETE",
    }),

  getDlVideos: () => request<DlCourseResponse>("/deep-learning/videos"),
  addDlVideo: (payload: {
    video_number: number;
    video_title: string;
    completion_date?: string;
    notes?: string;
  }) =>
    request<DlCourseEntry>("/deep-learning/videos", {
      method: "POST",
      body: JSON.stringify(payload),
      idempotencyKey: makeIdempotencyKey(),
    }),
  deleteDlVideo: (entryId: number) =>
    request<{ deleted: boolean }>(`/deep-learning/videos/${entryId}`, {
      method: "DELETE",
    }),

  getCoins: () => request<CoinSummaryPayload>("/coins"),
  getHeatmap: (year?: number) =>
    request<HeatmapPayload>(year ? `/heatmap?year=${year}` : "/heatmap"),
  getPersonalBest: () =>
    request<{
      records: PersonalBestRecords;
      consistency: ConsistencySummary;
      scores: {
        today_score: number;
        yesterday_score: number;
        weekly_average_score: number;
        best_score: { score: number; date: string } | null;
        formula: string;
        history: ScoreHistoryEntry[];
      };
    }>("/personal-best"),

  getJournal: (params?: { q?: string; date?: string }) => {
    const qs = new URLSearchParams();
    if (params?.q) qs.set("q", params.q);
    if (params?.date) qs.set("date", params.date);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return request<{ entries: JournalEntry[] }>(`/journal${suffix}`);
  },
  addJournal: (payload: Omit<JournalEntry, "id" | "created_at" | "updated_at">) =>
    request<JournalEntry>("/journal", {
      method: "POST",
      body: JSON.stringify(payload),
      idempotencyKey: makeIdempotencyKey(),
      queueOnOffline: true,
      queueLabel: `Journal entry (${payload.entry_date})`,
    }),
  updateJournal: (
    entryId: number,
    payload: Partial<Omit<JournalEntry, "id" | "created_at" | "updated_at">>
  ) =>
    request<JournalEntry>(`/journal/${entryId}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  deleteJournal: (entryId: number) =>
    request<{ deleted: boolean }>(`/journal/${entryId}`, {
      method: "DELETE",
    }),

  getAnalytics: (params?: {
    rangeType?: AnalyticsRangeType;
    startDate?: string;
    endDate?: string;
    period?: SemesterPeriodFilter;
  }) => {
    const qs = new URLSearchParams();
    if (params?.rangeType) qs.set("range_type", params.rangeType);
    if (params?.startDate) qs.set("start_date", params.startDate);
    if (params?.endDate) qs.set("end_date", params.endDate);
    if (params?.period) qs.set("period", params.period);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return request<AnalyticsPayload>(`/analytics${suffix}`);
  },

  getHistory: () => request<{ days: HistoryDaySummary[] }>("/history"),

  getSettings: () => request<SettingsPayload>("/settings"),
  updateSettings: (payload: Record<string, unknown>) =>
    request<SettingsPayload>("/settings", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  getBackups: () => request<BackupListResponse>("/backups"),
  createBackup: () =>
    request<{ filename: string; backup_type: string; size_bytes: number; created_at: string }>(
      "/backups",
      { method: "POST" }
    ),
  restoreBackup: (filename: string, confirmation: string) =>
    request<{ restored: boolean; filename: string }>("/backups/restore", {
      method: "POST",
      body: JSON.stringify({ filename, confirmation }),
    }),
  downloadBackup: (filename: string) =>
    downloadWithAuth(`/backups/${encodeURIComponent(filename)}/download`, filename),

  listFiles: () => request<{ files: UploadedFileItem[] }>("/files"),
  uploadFile: (file: File, category = "attachment", notes = "") => {
    const fd = new FormData();
    fd.append("file", file);
    fd.append("category", category);
    fd.append("notes", notes);
    return request<UploadedFileItem>("/files", {
      method: "POST",
      body: fd,
    });
  },
  downloadFile: (fileId: number, filename: string) =>
    downloadWithAuth(`/files/${fileId}`, filename),
  deleteFile: (fileId: number) =>
    request<{ deleted: boolean }>(`/files/${fileId}`, {
      method: "DELETE",
    }),

  resetAllData: (confirmation: string) =>
    request<{ reset: boolean }>("/reset", {
      method: "POST",
      body: JSON.stringify({ confirmation }),
    }),

  downloadExport: (
    format: "csv" | "json" | "coins_csv" | "journal_json" | "analytics_json",
    filename: string
  ) => downloadWithAuth(`/export?format=${format}`, filename),

  exportUrl: (
    format: "csv" | "json" | "coins_csv" | "journal_json" | "analytics_json"
  ) => `${API_BASE}/export?format=${format}`,
};
