import React from "react";
import { CalendarClock, CheckCircle2, Clock, Info } from "lucide-react";
import { useStudy } from "../context/StudyContext";
import { SessionChecklistCard } from "../components/SessionChecklistCard";
import { EmptyState, PageHeader } from "../components/ui/Feedback";
import { EmptyEntriesIllustration } from "../components/ui/Illustrations";
import { SubjectIconBadge, getSubjectMeta } from "../components/ui/SubjectMeta";
import { formatDisplayDate, formatDurationShort } from "../utils/time";

interface SimpleSubjectPageProps {
  subjectKey: "advanced_ml" | "sql" | "english";
}

const META: Record<
  "advanced_ml" | "sql" | "english",
  {
    title: string;
    subtitle: string;
    taskKey: string;
    timerKey: string;
    completeLabel: string;
  }
> = {
  advanced_ml: {
    title: "Advanced Machine Learning Tracker",
    subtitle: "Focused daily 45-minute session. You decide what to study.",
    taskKey: "aml_s1",
    timerKey: "advanced_ml",
    completeLabel: "Complete Session",
  },
  sql: {
    title: "SQL Tracker",
    subtitle: "Two focused 45-minute sessions (90 minutes total daily) until 8 January 2027.",
    taskKey: "sql_s1",
    timerKey: "sql_s1",
    completeLabel: "Complete Session 1",
  },
  english: {
    title: "English Speaking Tracker",
    subtitle: "Daily 30-minute speaking practice.",
    taskKey: "eng_s1",
    timerKey: "english",
    completeLabel: "Complete English Practice",
  },
};

export const SimpleSubjectPage: React.FC<SimpleSubjectPageProps> = ({ subjectKey }) => {
  const { dayData, liveSubjectSeconds } = useStudy();
  if (!dayData) return null;

  const meta = META[subjectKey];
  const themeMeta = getSubjectMeta(subjectKey);
  const subj = dayData.subjects.find((s) => s.key === subjectKey);
  const defaultTargetBySubject: Record<string, number> = {
    advanced_ml: 45,
    sql: 90,
    english: 30,
  };
  const targetMin = subj?.daily_target_minutes ?? defaultTargetBySubject[subjectKey] ?? 45;
  const studiedSec = liveSubjectSeconds[subjectKey] || 0;
  const targetPct = Math.min(100, Math.round((studiedSec / Math.max(1, targetMin * 60)) * 100));

  const sqlSession1 = dayData.tasks.find((t) => t.task_key === "sql_s1");
  const sqlSession2 = dayData.tasks.find((t) => t.task_key === "sql_s2");
  const singleTask = dayData.tasks.find((t) => t.task_key === meta.taskKey);

  const sqlCompletedCount = [sqlSession1, sqlSession2].filter(
    (t) => t?.status === "completed"
  ).length;
  const sqlTotalSessions = [sqlSession1, sqlSession2].filter(Boolean).length;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Subject Tracker"
        icon={<SubjectIconBadge subjectKey={subjectKey} size="lg" />}
        title={meta.title}
        description={meta.subtitle}
        actions={
          <div className="tracker-card px-4 py-2.5 text-right">
            <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              Studied Today
            </div>
            <div className="font-mono-tabular mt-0.5 text-lg font-semibold text-[var(--text-primary)]">
              {formatDurationShort(studiedSec)}{" "}
              <span className="text-xs font-normal text-[var(--text-muted)]">
                / {targetMin}m ({targetPct}%)
              </span>
            </div>
          </div>
        }
      />

      {/* Combined Daily Subject Progress */}
      <div className="tracker-card p-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 font-medium text-[var(--text-secondary)]">
            <Clock className="h-3.5 w-3.5" style={{ color: themeMeta.hex }} />
            <span>
              {subjectKey === "sql"
                ? "Combined Daily SQL Target Progress (0–90m)"
                : `Daily ${themeMeta.label} Target Progress`}
            </span>
          </div>
          <div className="flex items-center gap-2">
            {subjectKey === "sql" && sqlTotalSessions > 0 && (
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                  sqlCompletedCount === sqlTotalSessions
                    ? "border-emerald-500/30 bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
                    : "border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]"
                }`}
              >
                <CheckCircle2 className="h-3 w-3" />
                {sqlCompletedCount} / {sqlTotalSessions} sessions done
              </span>
            )}
            <span className="font-mono-tabular font-semibold text-[var(--text-primary)]">
              {targetPct}%
            </span>
          </div>
        </div>
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
          <div
            className={`h-full rounded-full transition-all duration-300 ${themeMeta.barClass}`}
            style={{ width: `${targetPct}%` }}
          />
        </div>
      </div>

      {subjectKey === "sql" && (
        <div className="tracker-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-emerald-500/25 bg-emerald-500/10 text-emerald-500">
                <CalendarClock className="h-4 w-4" />
              </span>
              <div>
                <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                  SQL Progress Until Semester 4 (
                  {dayData.sql_progress.until_date
                    ? formatDisplayDate(dayData.sql_progress.until_date)
                    : "8 January 2027"}
                  )
                </div>
                <div className="mt-1 text-sm font-semibold text-[var(--text-primary)]">
                  {dayData.sql_progress.completed_days} / {dayData.sql_progress.target_days} days completed{" "}
                  <span className="text-xs font-normal text-[var(--text-muted)]">
                    (Break Day {dayData.sql_progress.holiday_day_number})
                  </span>
                </div>
              </div>
            </div>
            <div className="w-full max-w-[220px]">
              <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                  style={{
                    width: `${Math.min(
                      100,
                      Math.round(
                        (dayData.sql_progress.completed_days /
                          Math.max(1, dayData.sql_progress.target_days)) *
                          100
                      )
                    )}%`,
                  }}
                />
              </div>
            </div>
          </div>

          {!dayData.sql_progress.active_for_date && (
            <div className="mt-3 flex items-center gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/5 px-3 py-2 text-xs text-[var(--text-secondary)]">
              <Info className="h-4 w-4 shrink-0 text-emerald-500" />
              <span>
                Semester 4 has begun, so SQL is no longer a compulsory daily task. You can
                re-enable compulsory SQL anytime in Settings.
              </span>
            </div>
          )}
        </div>
      )}

      {subjectKey === "sql" ? (
        sqlSession1 || sqlSession2 ? (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {sqlSession1 && (
              <SessionChecklistCard
                task={sqlSession1}
                timerKey="sql_s1"
                sessionBadge={`Session 1 · ${sqlSession1.target_minutes}m`}
                completeLabel="Complete Session 1"
              />
            )}
            {sqlSession2 && (
              <SessionChecklistCard
                task={sqlSession2}
                timerKey="sql_s2"
                sessionBadge={`Session 2 · ${sqlSession2.target_minutes}m`}
                completeLabel="Complete Session 2"
              />
            )}
          </div>
        ) : (
          <EmptyState
            illustration={<EmptyEntriesIllustration className="h-16 w-20" />}
            title="No SQL sessions scheduled today"
            description="SQL is currently disabled or outside its scheduled period for today. You can enable it in Settings."
          />
        )
      ) : singleTask ? (
        <SessionChecklistCard
          task={singleTask}
          timerKey={meta.timerKey}
          sessionBadge={`${singleTask.target_minutes}m Daily Block`}
          completeLabel={meta.completeLabel}
        />
      ) : (
        <EmptyState
          illustration={<EmptyEntriesIllustration className="h-16 w-20" />}
          title="No active task scheduled today"
          description="This subject is currently disabled or outside its scheduled period for today. You can enable it in Settings."
        />
      )}
    </div>
  );
};
