import React from "react";
import { Info } from "lucide-react";
import { useStudy } from "../context/StudyContext";
import { SessionChecklistCard } from "../components/SessionChecklistCard";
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
    subtitle: "90 minutes (1 hour 30 minutes) every day until 8 January 2027 (Semester 4).",
    taskKey: "sql_s1",
    timerKey: "sql",
    completeLabel: "Complete Session",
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
  const subj = dayData.subjects.find((s) => s.key === subjectKey);
  const defaultTargetBySubject: Record<string, number> = {
    advanced_ml: 45,
    sql: 90,
    english: 30,
  };
  const targetMin = subj?.daily_target_minutes ?? defaultTargetBySubject[subjectKey] ?? 45;
  const studiedSec = liveSubjectSeconds[subjectKey] || 0;
  const task = dayData.tasks.find((t) => t.task_key === meta.taskKey);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
        <div>
          <h1 className="text-xl font-semibold text-[var(--text-primary)]">{meta.title}</h1>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">{meta.subtitle}</p>
        </div>
        <div className="text-right">
          <div className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
            Studied Today
          </div>
          <div className="font-mono-tabular text-lg font-semibold text-[var(--text-primary)]">
            {formatDurationShort(studiedSec)}{" "}
            <span className="text-xs font-normal text-[var(--text-muted)]">
              / {targetMin}m
            </span>
          </div>
        </div>
      </div>

      {subjectKey === "sql" && (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]">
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
            <div className="w-full max-w-[200px]">
              <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                <div
                  className="h-full rounded-full bg-indigo-500 transition-all"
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
            <div className="mt-3 flex items-center gap-2 rounded-lg bg-[var(--bg-subtle)] px-3 py-2 text-xs text-[var(--text-secondary)]">
              <Info className="h-4 w-4 shrink-0 text-indigo-500" />
              <span>
                Semester 4 has begun, so SQL is no longer a compulsory daily task. You can
                re-enable compulsory SQL anytime in Settings.
              </span>
            </div>
          )}
        </div>
      )}

      {task ? (
        <SessionChecklistCard
          task={task}
          timerKey={meta.timerKey}
          completeLabel={meta.completeLabel}
        />
      ) : (
        <div className="rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-6 text-center text-sm text-[var(--text-secondary)]">
          This subject is currently disabled or outside its scheduled period for today. You can
          enable it in Settings.
        </div>
      )}
    </div>
  );
};
