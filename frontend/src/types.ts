export type ThemeMode = "dark" | "light";

export type ExtraStudySubject =
  | "dsa"
  | "deep_learning"
  | "advanced_ml"
  | "sql"
  | "english"
  | "other";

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
  leetcode_url: string;
  difficulty: "" | "Easy" | "Medium" | "Hard";
  time_spent_minutes: number;
  notes: string;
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

export interface SqlProgress {
  completed_days: number;
  target_days: number;
  holiday_day_number: number;
  active_for_date: boolean;
  until_date?: string;
}

export interface DayPayload {
  date: string;
  today: string;
  is_today: boolean;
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
  dsa_revision_minutes: number;
  streak_min_minutes: number;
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

export interface AnalyticsPayload {
  filter: {
    range_type: AnalyticsRangeType;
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
  };
  weekly: {
    start_date: string;
    end_date: string;
    total_seconds: number;
    daily_average_seconds: number;
    most_productive_day: {
      date: string;
      total_seconds: number;
      hours: number;
    } | null;
    by_subject_seconds: Record<string, number>;
    completed_dsa_questions: number;
    backlog_remaining: number;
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
  notes: string;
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
