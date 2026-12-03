export type ThemeMode = "dark" | "light";

export type ExtraStudySubject =
  | "dsa"
  | "deep_learning"
  | "advanced_ml"
  | "sql"
  | "english"
  | "other";

export type NavPage =
  | "dashboard"
  | "checklist"
  | "dsa"
  | "deep_learning"
  | "advanced_ml"
  | "sql"
  | "english"
  | "backlog"
  | "analytics"
  | "heatmap"
  | "calendar"
  | "history"
  | "journal"
  | "personal_best"
  | "coins"
  | "settings";

export interface SubjectConfig {
  key: string;
  name: string;
  short_name: string;
  daily_target_minutes: number;
  enabled: boolean;
  sort_order: number;
}

export interface DsaDetails {
  id: number;
  task_id: number;
  date: string;
  is_revision: boolean;
  topic: string;
  question_name: string;
  leetcode_number: string;
  leetcode_url: string;
  difficulty: "" | "Easy" | "Medium" | "Hard";
  time_spent_minutes: number;
  notes: string;
}

export interface DsaRevisionHistoryItem {
  id: number;
  revision_date: string;
  topic: string;
  question_name: string;
  leetcode_number: string;
  leetcode_url: string;
  difficulty: string;
  notes: string;
  created_at: string;
}

export interface DailyTask {
  id: number;
  date: string;
  task_key: string;
  subject_key: string;
  title: string;
  task_type: "dsa_new" | "dsa_revision" | "session";
  target_minutes: number;
  status: "pending" | "completed";
  completion_mode: "quick" | "stopwatch" | null;
  credited_seconds: number;
  completed_at: string | null;
  notes: string;
  sort_order: number;
  dsa_details: DsaDetails | null;
}

export interface TimerState {
  timer_key: string;
  subject_key: string;
  task_key: string | null;
  backlog_item_id: number | null;
  label: string;
  status: "idle" | "running" | "paused";
  started_at: string | null;
  accumulated_seconds: number;
  current_elapsed_seconds: number;
  active_date: string | null;
  updated_at: string;
}

export interface BacklogItem {
  id: number;
  origin_task_id: number;
  origin_date: string;
  subject_key: string;
  subject_name: string;
  task_title: string;
  original_target_minutes: number;
  status: "pending" | "completed" | "skipped";
  carry_forward_count: number;
  age_days: number;
  age_label: string;
  completion_mode: "quick" | "stopwatch" | null;
  credited_seconds: number;
  resolved_date: string | null;
  resolved_at: string | null;
  notes: string;
  created_at: string;
}

export interface ManualStudyEntry {
  id: number;
  study_date: string;
  subject_key: ExtraStudySubject;
  subject_name: string;
  duration_minutes: number;
  description: string;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface JournalEntry {
  id: number;
  entry_date: string;
  studied_text: string;
  understood_text: string;
  difficult_text: string;
  revise_text: string;
  improve_text: string;
  general_notes: string;
  created_at: string;
  updated_at: string;
}

export interface SqlProgress {
  completed_days: number;
  target_days: number;
  holiday_day_number: number;
  active_for_date: boolean;
  until_date?: string;
}

export interface CoinTransactionItem {
  id: number;
  event_date: string;
  delta_coins: number;
  balance_after: number;
  delta_minutes: number;
  eligible_minutes_after: number;
  reason: string;
  reference_type: string;
  reference_id: string;
  created_at: string;
}

export interface CoinSummaryPayload {
  total_coins: number;
  coins_today: number;
  coins_this_week: number;
  coins_this_month: number;
  total_eligible_seconds: number;
  total_eligible_minutes: number;
  remaining_minutes_toward_next: number;
  minutes_per_coin: number;
  coins_by_date: Record<string, number>;
  date_progress: Array<{
    date: string;
    minutes_studied: number;
    cumulative_minutes: number;
    coins_earned: number;
    cumulative_coins: number;
    carry_forward_minutes: number;
  }>;
  transactions?: CoinTransactionItem[];
}

export interface DayPayload {
  date: string;
  today: string;
  is_today: boolean;
  semester_period: "holiday" | "semester4";
  revision_topic: string | null;
  notes: string;
  daily_target_minutes: number;
  checklist_seconds: number;
  stopwatch_seconds: number;
  extra_seconds: number;
  studied_seconds: number;
  remaining_seconds: number;
  progress_percent: number;
  extra_entries: ManualStudyEntry[];
  journal_entries: JournalEntry[];
  lifetime_total_seconds: number;
  subject_seconds: Record<string, number>;
  completed_tasks_count: number;
  pending_tasks_count: number;
  backlog_pending_count: number;
  backlog_created_from_day: BacklogItem[];
  days_until_sem4: number | null;
  semester_start_date: string | null;
  total_holiday_days: number;
  elapsed_holiday_days: number;
  countdown_progress_percent: number;
  streak_days: number;
  streak_min_minutes: number;
  coin_summary: {
    total_coins: number;
    coins_today: number;
    coins_earned_on_date: number;
    remaining_minutes_toward_next: number;
    total_eligible_minutes: number;
  };
  daily_score: {
    score: number;
    today_score: number;
    yesterday_score: number;
    weekly_average_score: number;
    best_score: { score: number; date: string } | null;
    formula: string;
  };
  weekly_consistency: {
    weekly_consistency_percent: number;
    days_meeting_min_this_week: number;
    days_studied_this_week: number;
    consistency_min_minutes: number;
    longest_streak_days: number;
    total_qualifying_days: number;
  };
  sql_progress: SqlProgress;
  motivational_message: string;
  tasks: DailyTask[];
  timers: TimerState[];
  subjects: SubjectConfig[];
}

export interface SettingsPayload {
  user_name: string;
  semester_start_date: string | null;
  start_date: string;
  daily_target_minutes: number;
  auto_sync_daily_target: boolean;
  dsa_new_question_minutes: number;
  dsa_revision_minutes: number;
  streak_min_minutes: number;
  weekly_consistency_min_minutes: number;
  score_min_minutes: number;
  timezone: string;
  theme: ThemeMode;
  daily_reminder_enabled: boolean;
  daily_reminder_time: string;
  sql_auto_disable_after_10_days: boolean;
  subjects: SubjectConfig[];
  revision_topics: string[];
}

export interface DlCourseEntry {
  id: number;
  video_number: number;
  video_title: string;
  completion_date: string;
  notes: string;
  created_at: string;
}

export interface DlCourseResponse {
  total_videos: number;
  latest: DlCourseEntry | null;
  entries: DlCourseEntry[];
}

export type AnalyticsRangeType = "today" | "7d" | "30d" | "all" | "custom";
export type SemesterPeriodFilter = "all" | "holiday" | "semester4";

export interface ScoreHistoryEntry {
  date: string;
  score: number;
  target_component: number;
  task_component: number;
  consistency_component: number;
  actual_minutes: number;
  target_minutes: number;
}

export interface ConsistencySummary {
  current_streak_days: number;
  longest_streak_days: number;
  longest_streak_range: { start_date: string; end_date: string } | null;
  total_qualifying_days: number;
  consistency_min_minutes: number;
  days_studied_this_week: number;
  days_meeting_min_this_week: number;
  days_meeting_full_target_this_week: number;
  weekly_consistency_percent: number;
  weekly_total_seconds: number;
  weekly_average_seconds: number;
  best_study_day_this_week: { date: string; total_seconds: number } | null;
  weekly_history: Array<{
    week_start: string;
    week_end: string;
    total_seconds: number;
    hours: number;
    days_meeting_min: number;
    days_studied: number;
    consistency_percent: number;
  }>;
}

export interface PersonalBestRecords {
  highest_day: { seconds: number; hours: number; date: string; is_today: boolean } | null;
  highest_week: { seconds: number; hours: number; start_date: string; end_date: string } | null;
  highest_month: { seconds: number; hours: number; month_key: string; month_label: string } | null;
  highest_score: { score: number; date: string } | null;
  longest_streak: { days: number; start_date?: string; end_date?: string } | null;
  most_dsa_questions_day: { count: number; date: string } | null;
  most_consistent_week: {
    consistency_percent: number;
    days_met: number;
    start_date: string;
    end_date: string;
  } | null;
  most_coins_day: { coins: number; date: string } | null;
}

export interface HeatmapPayload {
  year: number;
  available_years: number[];
  total_seconds: number;
  active_days: number;
  days: Array<{
    date: string;
    total_seconds: number;
    hours: number;
    target_minutes: number;
    completion_percent: number;
    coins_earned: number;
    completed_tasks: number;
    total_tasks: number;
    intensity: 0 | 1 | 2 | 3 | 4;
  }>;
}

export interface AnalyticsPayload {
  filter: {
    range_type: AnalyticsRangeType;
    period: SemesterPeriodFilter;
    start_date: string;
    end_date: string;
    total_seconds: number;
    has_data: boolean;
  };
  daily_series: Array<{
    date: string;
    label: string;
    total_seconds: number;
    total_hours: number;
    checklist_hours: number;
    stopwatch_hours: number;
    extra_hours: number;
    target_hours: number;
    completion_percent: number;
    subjects: Record<string, number>;
  }>;
  subject_distribution: Array<{
    key: string;
    name: string;
    seconds: number;
    hours: number;
    percentage: number;
  }>;
  target_completion: {
    target_hours: number;
    checklist_stopwatch_hours: number;
    extra_hours: number;
    total_actual_hours: number;
    completion_percent: number;
  };
  today: {
    date: string;
    studied_seconds: number;
    checklist_seconds: number;
    stopwatch_seconds: number;
    extra_seconds: number;
    daily_target_minutes: number;
    subject_seconds: Record<string, number>;
    completed_tasks_count: number;
    pending_tasks_count: number;
    backlog_pending_count: number;
    task_completion_percent: number;
  };
  lifetime: {
    start_date: string;
    total_seconds: number;
    checklist_seconds: number;
    stopwatch_seconds: number;
    extra_seconds: number;
    daily_average_seconds: number;
    by_subject_seconds: Record<string, number>;
    completed_dsa_questions: number;
    completed_revision_questions: number;
    task_completion_percent: number;
    streak_days: number;
    total_eligible_minutes: number;
    total_coins: number;
  };
  weekly: {
    start_date: string;
    end_date: string;
    total_seconds: number;
    prev_week_total_seconds: number;
    delta_vs_prev_week_percent: number | null;
    daily_average_seconds: number;
    most_productive_day: {
      date: string;
      total_seconds: number;
      hours: number;
    } | null;
    by_subject_seconds: Record<string, number>;
    completed_dsa_questions: number;
    completed_revisions: number;
    backlog_created: number;
    backlog_completed: number;
    backlog_remaining: number;
    average_score: number;
    consistency_percent: number;
    coins_earned: number;
    days: Array<{
      date: string;
      label: string;
      total_seconds: number;
      hours: number;
      target_hours: number;
      extra_hours: number;
      subjects: Record<string, number>;
    }>;
  };
  monthly: {
    month_label: string;
    start_date: string;
    end_date: string;
    total_seconds: number;
    by_subject_seconds: Record<string, number>;
  };
  coins: CoinSummaryPayload;
  scores: {
    today_score: number;
    yesterday_score: number;
    weekly_average_score: number;
    best_score: { score: number; date: string } | null;
    formula: string;
    history: ScoreHistoryEntry[];
  };
  consistency: ConsistencySummary;
  personal_best: PersonalBestRecords;
  calendar: Array<{
    date: string;
    total_seconds: number;
    hours: number;
    target_minutes: number;
    target_met: boolean;
    streak_met: boolean;
    completed_tasks: number;
    total_tasks: number;
  }>;
}

export interface HistoryDaySummary {
  date: string;
  total_seconds: number;
  extra_seconds: number;
  subject_seconds: Record<string, number>;
  daily_target_minutes: number;
  revision_topic: string | null;
  completed_tasks: number;
  pending_tasks: number;
  dsa_completed: number;
  backlog_created_count: number;
  coins_earned: number;
  daily_score: number;
  has_journal: boolean;
  notes: string;
}

export interface BackupListResponse {
  backup_dir: string;
  backups: Array<{
    id: number;
    filename: string;
    backup_type: string;
    size_bytes: number;
    storage_provider?: string;
    checksum_sha256?: string;
    created_at: string;
  }>;
}

export interface UploadedFileItem {
  id: number;
  original_filename: string;
  stored_key: string;
  content_type: string;
  size_bytes: number;
  sha256: string;
  category: string;
  storage_provider: string;
  notes: string;
  created_at: string;
}

export interface AuthOwner {
  id: number;
  email: string;
  username: string;
}

export interface AuthStatusResponse {
  authenticated: boolean;
  setup_required: boolean;
  public_registration_enabled: boolean;
  can_bootstrap: boolean;
  owner: AuthOwner | null;
  csrf_token: string | null;
}

export interface LoginResponse {
  authenticated: boolean;
  owner: AuthOwner;
  csrf_token: string;
  expires_at: string;
}

export type SyncStatusKind = "idle" | "saving" | "saved" | "offline" | "error";

export interface SyncStatusState {
  status: SyncStatusKind;
  message?: string;
  queuedCount: number;
  lastSavedAt: number | null;
}

export interface TimerConflictResponse {
  conflict: true;
  active_timer: {
    timer_key: string;
    subject_key: string;
    label: string;
    current_elapsed_seconds: number;
  };
}

export interface TimerSuccessResponse {
  conflict: false;
  timers: TimerState[];
}
