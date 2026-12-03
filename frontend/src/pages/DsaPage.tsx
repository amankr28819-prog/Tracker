import React, { useEffect, useState } from "react";
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  ExternalLink,
  Maximize2,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Square,
} from "lucide-react";
import { api } from "../api";
import { useStudy } from "../context/StudyContext";
import { TimerWidget } from "../components/TimerWidget";
import type { DailyTask, DsaRevisionHistoryItem } from "../types";
import { formatDisplayDate, formatDurationShort, formatHMS, getLiveTimerSeconds } from "../utils/time";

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
  const {
    requestTaskToggle,
    updateDsaQuestion,
    getTimerByKey,
    timerAction,
    nowMs,
    enterFocusMode,
  } = useStudy();

  const [expanded, setExpanded] = useState(true);
  const details = task.dsa_details;

  const [topic, setTopic] = useState(details?.topic || "");
  const [questionName, setQuestionName] = useState(details?.question_name || "");
  const [leetcodeNumber, setLeetcodeNumber] = useState(details?.leetcode_number || "");
  const [leetcodeUrl, setLeetcodeUrl] = useState(details?.leetcode_url || "");
  const [difficulty, setDifficulty] = useState<"" | "Easy" | "Medium" | "Hard">(
    details?.difficulty || ""
  );
  const [notes, setNotes] = useState(details?.notes || "");
  const [savedNotice, setSavedNotice] = useState(false);

  React.useEffect(() => {
    setTopic(details?.topic || "");
  }, [details?.topic]);

  const done = task.status === "completed";
  const timer = getTimerByKey(task.task_key);
  const elapsed = timer ? getLiveTimerSeconds(timer, nowMs) : 0;
  const isRunning = timer?.status === "running";
  const isPaused = timer?.status === "paused";
  const isIdle = !timer || timer.status === "idle";

  const persistFields = async (
    overrides?: Partial<{
      topic: string;
      question_name: string;
      leetcode_number: string;
      leetcode_url: string;
      difficulty: "" | "Easy" | "Medium" | "Hard";
      notes: string;
    }>
  ) => {
    await updateDsaQuestion(task.id, {
      topic: overrides?.topic ?? topic,
      question_name: overrides?.question_name ?? questionName,
      leetcode_number: overrides?.leetcode_number ?? leetcodeNumber,
      leetcode_url: overrides?.leetcode_url ?? leetcodeUrl,
      difficulty: overrides?.difficulty ?? difficulty,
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
            disabled={!done && !isIdle}
            onClick={() => requestTaskToggle(task)}
            className="text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-40 disabled:cursor-not-allowed"
            title={
              !done && !isIdle
                ? "Stopwatch is active — click Complete on stopwatch to save actual time"
                : done
                  ? "Undo completion"
                  : `Quick Complete (+${task.target_minutes}m)`
            }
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
                {task.title} — {task.target_minutes} minutes
              </span>

              {done && task.completion_mode && (
                <span className="rounded bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                  {task.completion_mode === "stopwatch" ? "Stopwatch" : "Quick"} ·{" "}
                  {formatDurationShort(task.credited_seconds)}
                </span>
              )}

              {questionName && (
                <span className="text-xs font-medium text-indigo-500">
                  · {questionName}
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

        <div className="flex flex-wrap items-center gap-1.5">
          {savedNotice && (
            <span className="mr-1 text-[11px] font-medium text-emerald-500">Saved</span>
          )}

          {/* Individual Question Stopwatch Controls */}
          {timer && !done && (
            <div className="flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2 py-1">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  isRunning
                    ? "bg-emerald-500 animate-pulse"
                    : isPaused
                      ? "bg-amber-500"
                      : "bg-[var(--border-strong)]"
                }`}
              />
              <span className="font-mono-tabular text-xs font-medium text-[var(--text-primary)] mr-1">
                {formatHMS(elapsed)}
              </span>

              {isIdle && (
                <button
                  type="button"
                  onClick={() => timerAction(timer.timer_key, "start")}
                  className="rounded bg-indigo-600 px-2 py-0.5 text-[11px] font-medium text-white hover:bg-indigo-500"
                  title="Start question stopwatch"
                >
                  <Play className="inline h-3 w-3 mr-0.5" />
                  Start
                </button>
              )}
              {isRunning && (
                <button
                  type="button"
                  onClick={() => timerAction(timer.timer_key, "pause")}
                  className="rounded bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-600 dark:text-amber-400"
                >
                  <Pause className="inline h-3 w-3 mr-0.5" />
                  Pause
                </button>
              )}
              {isPaused && (
                <button
                  type="button"
                  onClick={() => timerAction(timer.timer_key, "resume")}
                  className="rounded bg-indigo-600 px-2 py-0.5 text-[11px] font-medium text-white hover:bg-indigo-500"
                >
                  <Play className="inline h-3 w-3 mr-0.5" />
                  Resume
                </button>
              )}
              {!isIdle && (
                <>
                  <button
                    type="button"
                    onClick={() => timerAction(timer.timer_key, "stop")}
                    className="rounded px-1.5 py-0.5 text-[11px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                    title="Stop & save elapsed time"
                  >
                    <Square className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      timerAction(timer.timer_key, "stop", { completeTask: true })
                    }
                    className="rounded bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400"
                    title="Complete question with actual stopwatch time"
                  >
                    <Check className="inline h-3 w-3 mr-0.5" />
                    Complete
                  </button>
                  <button
                    type="button"
                    onClick={() => timerAction(timer.timer_key, "reset")}
                    className="rounded px-1.5 py-0.5 text-[11px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
                    title="Reset stopwatch"
                  >
                    <RotateCcw className="h-3 w-3" />
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => enterFocusMode(timer.timer_key)}
                className="rounded p-0.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                title="Focus Mode"
              >
                <Maximize2 className="h-3 w-3" />
              </button>
            </div>
          )}

          {done && (
            <button
              type="button"
              onClick={() => requestTaskToggle(task)}
              className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <RotateCcw className="h-3 w-3" />
              Undo
            </button>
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
                Question Name
              </label>
              <input
                type="text"
                value={questionName}
                onChange={(e) => setQuestionName(e.target.value)}
                onBlur={() => persistFields()}
                placeholder="e.g. Maximum Subarray"
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
                LeetCode #
              </label>
              <input
                type="text"
                value={leetcodeNumber}
                onChange={(e) => setLeetcodeNumber(e.target.value)}
                onBlur={() => persistFields()}
                placeholder="e.g. 53"
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-mono-tabular text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-indigo-500 focus:outline-none"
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
  const [revHistory, setRevHistory] = useState<DsaRevisionHistoryItem[]>([]);

  const loadRevHistory = async () => {
    try {
      const res = await api.getDsaRevisionHistory();
      setRevHistory(res.items);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadRevHistory();
  }, [dayData?.revision_topic]);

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
      await loadRevHistory();
    } finally {
      setRegenerating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
        <div>
          <h1 className="text-xl font-semibold text-[var(--text-primary)]">
            DSA Tracker
          </h1>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Daily target: {dsaTargetMin} minutes (2.5 hours) · Quick-complete (25m each) or use each question&apos;s stopwatch.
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

      {/* General DSA Study Stopwatch (for extra DSA practice / reading) */}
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

        {revHistory.length > 0 && (
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              DSA Revision History
            </h3>
            <div className="divide-y divide-[var(--border-subtle)]">
              {revHistory.slice(0, 10).map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-[var(--text-primary)]">
                      {formatDisplayDate(item.revision_date)}
                    </span>
                    <span className="rounded bg-indigo-500/10 px-2 py-0.5 text-[11px] font-medium text-indigo-500">
                      {item.topic}
                    </span>
                    {item.question_name && (
                      <span className="text-[var(--text-secondary)]">
                        {item.leetcode_number ? `#${item.leetcode_number} ` : ""}
                        {item.question_name}
                      </span>
                    )}
                  </div>
                  {item.difficulty && (
                    <span className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] text-[var(--text-muted)]">
                      {item.difficulty}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
