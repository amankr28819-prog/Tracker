from __future__ import annotations

from typing import Literal, Optional
from pydantic import BaseModel, Field


class SubjectOut(BaseModel):
    key: str
    name: str
    short_name: str
    daily_target_minutes: int
    enabled: bool
    sort_order: int


class SubjectUpdate(BaseModel):
    daily_target_minutes: Optional[int] = Field(default=None, ge=0, le=720)
    enabled: Optional[bool] = None


class SettingsOut(BaseModel):
    user_name: str
    semester_start_date: Optional[str] = None
    start_date: str
    daily_target_minutes: int
    auto_sync_daily_target: bool
    dsa_new_question_minutes: int
    dsa_revision_minutes: int
    streak_min_minutes: int
    weekly_consistency_min_minutes: int
    score_min_minutes: int
    timezone: str
    theme: Literal["dark", "light"]
    daily_reminder_enabled: bool
    daily_reminder_time: str
    sql_auto_disable_after_10_days: bool
    subjects: list[SubjectOut]
    revision_topics: list[str]


class SettingsUpdate(BaseModel):
    user_name: Optional[str] = Field(default=None, min_length=1, max_length=60)
    semester_start_date: Optional[str] = None
    clear_semester_start_date: bool = False
    daily_target_minutes: Optional[int] = Field(default=None, ge=15, le=1440)
    auto_sync_daily_target: Optional[bool] = None
    dsa_new_question_minutes: Optional[int] = Field(default=None, ge=5, le=240)
    dsa_revision_minutes: Optional[int] = Field(default=None, ge=5, le=240)
    streak_min_minutes: Optional[int] = Field(default=None, ge=1, le=720)
    weekly_consistency_min_minutes: Optional[int] = Field(default=None, ge=1, le=720)
    score_min_minutes: Optional[int] = Field(default=None, ge=1, le=720)
    timezone: Optional[str] = None
    theme: Optional[Literal["dark", "light"]] = None
    daily_reminder_enabled: Optional[bool] = None
    daily_reminder_time: Optional[str] = None
    sql_auto_disable_after_10_days: Optional[bool] = None
    subjects: Optional[dict[str, SubjectUpdate]] = None
    revision_topics: Optional[list[str]] = None


class DsaQuestionOut(BaseModel):
    id: int
    task_id: int
    date: str
    is_revision: bool
    topic: str
    question_name: str
    leetcode_number: str
    leetcode_url: str
    difficulty: str
    time_spent_minutes: int
    notes: str


class DsaQuestionUpdate(BaseModel):
    topic: Optional[str] = None
    question_name: Optional[str] = None
    leetcode_number: Optional[str] = None
    leetcode_url: Optional[str] = None
    difficulty: Optional[Literal["", "Easy", "Medium", "Hard"]] = None
    time_spent_minutes: Optional[int] = Field(default=None, ge=0, le=1440)
    notes: Optional[str] = None


class DailyTaskOut(BaseModel):
    id: int
    date: str
    task_key: str
    subject_key: str
    title: str
    task_type: str
    target_minutes: int
    status: Literal["pending", "completed"]
    completion_mode: Optional[Literal["quick", "stopwatch"]] = None
    credited_seconds: int = 0
    completed_at: Optional[str] = None
    notes: str
    sort_order: int
    dsa_details: Optional[DsaQuestionOut] = None


class TaskUpdate(BaseModel):
    status: Optional[Literal["pending", "completed"]] = None
    notes: Optional[str] = None


class TimerStateOut(BaseModel):
    timer_key: str
    subject_key: str
    task_key: Optional[str] = None
    backlog_item_id: Optional[int] = None
    label: str
    status: Literal["idle", "running", "paused"]
    started_at: Optional[str] = None
    accumulated_seconds: int
    current_elapsed_seconds: int
    active_date: Optional[str] = None
    updated_at: str


class TimerActionRequest(BaseModel):
    force_switch: bool = False
    discard_current: bool = False
    complete_task: bool = False


class BacklogItemOut(BaseModel):
    id: int
    origin_task_id: int
    origin_date: str
    subject_key: str
    subject_name: str
    task_title: str
    original_target_minutes: int
    status: Literal["pending", "completed", "skipped"]
    carry_forward_count: int = 0
    age_days: int = 0
    age_label: str = "Created today"
    completion_mode: Optional[Literal["quick", "stopwatch"]] = None
    credited_seconds: int = 0
    resolved_date: Optional[str] = None
    resolved_at: Optional[str] = None
    notes: str
    created_at: str


class BacklogActionRequest(BaseModel):
    notes: Optional[str] = None


class DlCourseEntryIn(BaseModel):
    video_number: int = Field(..., ge=1, le=84)
    video_title: str = ""
    completion_date: Optional[str] = None
    notes: str = ""


class DlCourseEntryOut(BaseModel):
    id: int
    video_number: int
    video_title: str
    completion_date: str
    notes: str
    created_at: str


class DayNotesUpdate(BaseModel):
    notes: str


class ResetDataRequest(BaseModel):
    confirmation: str


class ManualStudyEntryIn(BaseModel):
    subject_key: Literal["dsa", "deep_learning", "advanced_ml", "sql", "english", "other"]
    duration_minutes: int = Field(..., ge=1, le=1440)
    study_date: Optional[str] = None
    description: str = ""
    notes: str = ""


class ManualStudyEntryUpdate(BaseModel):
    subject_key: Optional[Literal["dsa", "deep_learning", "advanced_ml", "sql", "english", "other"]] = None
    duration_minutes: Optional[int] = Field(default=None, ge=1, le=1440)
    study_date: Optional[str] = None
    description: Optional[str] = None
    notes: Optional[str] = None


class ManualStudyEntryOut(BaseModel):
    id: int
    study_date: str
    subject_key: str
    subject_name: str
    duration_minutes: int
    description: str
    notes: str
    created_at: str
    updated_at: str


class JournalEntryIn(BaseModel):
    entry_date: Optional[str] = None
    studied_text: str = ""
    understood_text: str = ""
    difficult_text: str = ""
    revise_text: str = ""
    improve_text: str = ""
    general_notes: str = ""


class JournalEntryUpdate(BaseModel):
    entry_date: Optional[str] = None
    studied_text: Optional[str] = None
    understood_text: Optional[str] = None
    difficult_text: Optional[str] = None
    revise_text: Optional[str] = None
    improve_text: Optional[str] = None
    general_notes: Optional[str] = None


class BackupRestoreRequest(BaseModel):
    filename: str
    confirmation: str


class LoginRequest(BaseModel):
    identifier: str = Field(..., min_length=1, max_length=160)
    password: str = Field(..., min_length=1, max_length=256)


class InitialOwnerSetupRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=160)
    username: str = Field(default="Aman", min_length=1, max_length=60)
    password: str = Field(..., min_length=8, max_length=256)
