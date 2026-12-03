import React, { useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  ExternalLink,
  RefreshCw,
} from "lucide-react";
import { useStudy } from "../context/StudyContext";
import { TimerWidget } from "../components/TimerWidget";
import type { DailyTask } from "../types";
import { formatDurationShort } from "../utils/time";

const DIFFICULTY_STYLES: Record<string, string> = {
  Easy: "bg-emerald-500/10 text-emerald-500 border-emerald-500/20",
  Medium: "bg-amber-500/10 text-amber-500 border-amber-500/20",
  Hard: "bg-red-500/10 text-red-500 border-red-500/20",
};

interface QuestionRowProps {
  task: DailyTask;
  isRevision?: boolean;
}

const DsaQuestionRow: React.FC<QuestionRowProps> = ({ task, isRevision = false }) => {
  const { updateTask, updateDsaQuestion } = useStudy();
  const [expanded, setExpanded] = useState(true);
  const details = task.dsa_details;

  const [topic, setTopic] = useState(details?.topic || "");
  const [questionName, setQuestionName] = useState(details?.question_name || "");
  const [leetcodeUrl, setLeetcodeUrl] = useState(details?.leetcode_url || "");
  const [difficulty, setDifficulty] = useState<"" | "Easy" | "Medium" | "Hard">(
    details?.difficulty || ""
  );
  const [timeSpent, setTimeSpent] = useState(
    details?.time_spent_minutes ? String(details.time_spent_minutes) : ""
  );
  const [notes, setNotes] = useState(details?.notes || "");
  const [savedNotice, setSavedNotice] = useState(false);

  // Sync topic when revision topic regenerates
  React.useEffect(() => {
    setTopic(details?.topic || "");
  }, [details?.topic]);

  const done = task.status === "completed";

  const persistFields = async (overrides?: Partial<{
    topic: string;
    question_name: string;
    leetcode_url: string;
    difficulty: "" | "Easy" | "Medium" | "Hard";
    time_spent_minutes: number;
    notes: string;
  }>) => {
    await updateDsaQuestion(task.id, {
      topic: overrides?.topic ?? topic,
      question_name: overrides?.question_name ?? questionName,
      leetcode_url: overrides?.leetcode_url ?? leetcodeUrl,
      difficulty: overrides?.difficulty ?? difficulty,
      time_spent_minutes:
        overrides?.time_spent_minutes ?? (Number(timeSpent) || 0),
      notes: overrides?.notes ?? notes,
    });
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1500);
  };

  const validUrl =
    leetcodeUrl.trim().startsWith("http://") || leetcodeUrl.trim().startsWith("https://");

  return (
    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
      <div className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() =>
              updateTask(task.id, { status: done ? "pending" : "completed" })
            }
            className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            aria-label={`Toggle ${task.title}`}
          >
            {done ? (
              <CheckCircle2 className="h-5 w-5 text-emerald-500" />
            ) : (
              <Circle className="h-5 w-5" />
            )}
          </button>

          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`text-sm font-medium ${
                  done
                    ? "line-through text-[var(--text-muted)]"
                    : "text-[var(--text-primary)]"
                }`}
              >
                {task.title}
              </span>
              {questionName && (
                <span className="text-xs font-medium text-indigo-500">
                  — {questionName}
                </span>
              )}
              {difficulty && (
                <span
                  className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${DIFFICULTY_STYLES[difficulty]}`}
                >
                  {difficulty}
                </span>
              )}
              {topic && !isRevision && (
                <span className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] text-[var(--text-secondary)]">
                  {topic}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {savedNotice && (
            <span className="text-[11px] font-medium text-emerald-500">Saved</span>
          )}
          {validUrl && (
            <a
              href={leetcodeUrl.trim()}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              LeetCode
              <ExternalLink className="h-3 w-3" />
            </a>
          )}
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="rounded-md p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            aria-label="Toggle question fields"
          >
            {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {!isRevision && (
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
                  Topic (your choice)
                </label>
                <input
                  type="text"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  onBlur={() => persistFields()}
                  placeholder="e.g. Arrays, Trees"
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-indigo-500 focus:outline-none"
                />
              </div>
            )}

            <div>
              <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
                Question Name / Number
              </label>
              <input
                type="text"
                value={questionName}
                onChange={(e) => setQuestionName(e.target.value)}
                onBlur={() => persistFields()}
                placeholder="e.g. 53. Maximum Subarray"
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
                LeetCode URL (optional)
              </label>
              <input
                type="url"
                value={leetcodeUrl}
                onChange={(e) => setLeetcodeUrl(e.target.value)}
                onBlur={() => persistFields()}
                placeholder="https://leetcode.com/problems/..."
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
                  Difficulty
                </label>
                <select
                  value={difficulty}
                  onChange={(e) => {
                    const val = e.target.value as "" | "Easy" | "Medium" | "Hard";
                    setDifficulty(val);
                    persistFields({ difficulty: val });
                  }}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1.5 text-xs text-[var(--text-primary)] focus:border-indigo-500 focus:outline-none"
                >
                  <option value="">Select</option>
                  <option value="Easy">Easy</option>
                  <option value="Medium">Medium</option>
                  <option value="Hard">Hard</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
                  Time (min)
                </label>
                <input
                  type="number"
                  min={0}
                  value={timeSpent}
                  onChange={(e) => setTimeSpent(e.target.value)}
                  onBlur={() => persistFields()}
                  placeholder="30"
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="mt-3">
            <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
              Notes (optional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              onBlur={() => persistFields()}
              placeholder="Key approach, edge cases, complexity..."
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>
      )}
    </div>
  );
};

export const DsaPage: React.FC = () => {
  const { dayData, liveSubjectSeconds, regenerateRevisionTopic } = useStudy();
  const [regenerating, setRegenerating] = useState(false);

  if (!dayData) return null;

  const dsaSubject = dayData.subjects.find((s) => s.key === "dsa");
  const dsaTargetMin = dsaSubject?.daily_target_minutes ?? 150;
  const dsaStudiedSec = liveSubjectSeconds["dsa"] || 0;

  const newQuestions = dayData.tasks.filter((t) => t.task_type === "dsa_new");
  const revisionTask = dayData.tasks.find((t) => t.task_type === "dsa_revision");

  const handleRegenerate = async () => {
    setRegenerating(true);
    try {
      await regenerateRevisionTopic();
    } finally {
      setRegenerating(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
        <div>
          <h1 className="text-xl font-semibold text-[var(--text-primary)]">
            DSA Tracker
          </h1>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Daily target: {dsaTargetMin} minutes (2.5 hours) · Log the questions you choose to solve.
          </p>
        </div>
        <div className="text-right">
          <div className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
            Studied Today
          </div>
          <div className="font-mono-tabular text-lg font-semibold text-[var(--text-primary)]">
            {formatDurationShort(dsaStudiedSec)}{" "}
            <span className="text-xs font-normal text-[var(--text-muted)]">
              / {dsaTargetMin}m
            </span>
          </div>
        </div>
      </div>

      {/* Dedicated DSA Timer */}
      <TimerWidget
        timerKey="dsa"
        targetMinutes={dsaTargetMin}
        todaySubjectSeconds={dsaStudiedSec}
        showReset
      />

      {/* New Questions Section */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            New Questions
          </h2>
          <span className="text-xs text-[var(--text-muted)]">
            {newQuestions.filter((q) => q.status === "completed").length} / {newQuestions.length} done
          </span>
        </div>

        <div className="space-y-2.5">
          {newQuestions.map((task) => (
            <DsaQuestionRow key={task.id} task={task} />
          ))}
        </div>
      </section>

      {/* Revision Question Section */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3.5">
          <div>
            <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              Daily Random Revision Topic
            </div>
            <div className="mt-0.5 text-sm font-semibold text-[var(--text-primary)]">
              Today&apos;s Random Revision Topic:{" "}
              <span className="text-indigo-500">
                {dayData.revision_topic || "Arrays"}
              </span>
            </div>
          </div>

          <button
            type="button"
            disabled={regenerating}
            onClick={handleRegenerate}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${regenerating ? "animate-spin" : ""}`} />
            Regenerate Topic
          </button>
        </div>

        {revisionTask && <DsaQuestionRow task={revisionTask} isRevision />}
      </section>
    </div>
  );
};
