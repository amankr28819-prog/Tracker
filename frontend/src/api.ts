import type {
  AnalyticsPayload,
  AnalyticsRangeType,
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
  ManualStudyEntry,
  PersonalBestRecords,
  ScoreHistoryEntry,
  SemesterPeriodFilter,
  SettingsPayload,
  TimerConflictResponse,
  TimerSuccessResponse,
} from "./types";

const API_BASE = "/api";

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(options?.headers || {}),
    },
    ...options,
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data?.detail) {
        message = typeof data.detail === "string" ? data.detail : JSON.stringify(data.detail);
      }
    } catch {
      // ignore non-json error body
    }
    throw new Error(message);
  }

  return res.json() as Promise<T>;
}

export const api = {
  getToday: () => request<DayPayload>("/day/today"),
  ensureDay: () => request<DayPayload>("/day/ensure", { method: "POST" }),
  getDay: (dateStr: string) => request<DayPayload>(`/day/${dateStr}`),
  updateDayNotes: (dateStr: string, notes: string) =>
    request<DayPayload>(`/day/${dateStr}/notes`, {
      method: "PUT",
      body: JSON.stringify({ notes }),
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
    }),

  updateDsaQuestion: (
    taskId: number,
    payload: Partial<Omit<DsaDetails, "id" | "task_id" | "date" | "is_revision">>
  ) =>
    request<DsaDetails>(`/dsa/questions/${taskId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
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

  resetAllData: (confirmation: string) =>
    request<{ reset: boolean }>("/reset", {
      method: "POST",
      body: JSON.stringify({ confirmation }),
    }),

  exportUrl: (
    format: "csv" | "json" | "coins_csv" | "journal_json" | "analytics_json"
  ) => `${API_BASE}/export?format=${format}`,
};
