import React, { useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { api } from "../api";
import { useStudy } from "../context/StudyContext";
import { SessionChecklistCard } from "../components/SessionChecklistCard";
import { EmptyState, PageHeader } from "../components/ui/Feedback";
import { EmptyEntriesIllustration } from "../components/ui/Illustrations";
import { SubjectIconBadge, getSubjectMeta } from "../components/ui/SubjectMeta";
import type { DlCourseResponse } from "../types";
import { formatDisplayDate, formatDurationShort } from "../utils/time";

export const DeepLearningPage: React.FC = () => {
  const { dayData, liveSubjectSeconds } = useStudy();
  const [courseData, setCourseData] = useState<DlCourseResponse | null>(null);
  const [videoNumber, setVideoNumber] = useState("");
  const [videoTitle, setVideoTitle] = useState("");
  const [completionDate, setCompletionDate] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadVideos = async () => {
    try {
      const res = await api.getDlVideos();
      setCourseData(res);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load course progress");
    }
  };

  useEffect(() => {
    loadVideos();
  }, []);

  useEffect(() => {
    if (dayData && !completionDate) {
      setCompletionDate(dayData.today);
    }
  }, [dayData?.today, completionDate]);

  if (!dayData) return null;

  const meta = getSubjectMeta("deep_learning");
  const dlSubject = dayData.subjects.find((s) => s.key === "deep_learning");
  const dlTargetMin = dlSubject?.daily_target_minutes ?? 90;
  const dlStudiedSec = liveSubjectSeconds["deep_learning"] || 0;
  const dailyPct = Math.min(100, Math.round((dlStudiedSec / (dlTargetMin * 60)) * 100));

  const session1 = dayData.tasks.find((t) => t.task_key === "dl_s1");
  const session2 = dayData.tasks.find((t) => t.task_key === "dl_s2");

  const handleAddVideo = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(videoNumber);
    if (!num || num < 1 || num > 84) {
      setErrorMsg("Enter a valid video number between 1 and 84.");
      return;
    }
    setErrorMsg(null);
    setSubmitting(true);
    try {
      await api.addDlVideo({
        video_number: num,
        video_title: videoTitle,
        completion_date: completionDate || dayData.today,
        notes,
      });
      setVideoNumber("");
      setVideoTitle("");
      setNotes("");
      await loadVideos();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to save video entry");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteVideo = async (id: number) => {
    await api.deleteDlVideo(id);
    await loadVideos();
  };

  const highestVideo = courseData?.latest?.video_number || 0;
  const pct = Math.min(100, Math.round((highestVideo / 84) * 100));

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Subject Tracker"
        icon={<SubjectIconBadge subjectKey="deep_learning" size="lg" />}
        title="Deep Learning Tracker"
        description={`CampusX 100 Days of Deep Learning (84 videos) · Daily target: ${dlTargetMin} minutes (1.5 hours).`}
        actions={
          <div className="tracker-card px-4 py-2.5 text-right">
            <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              Studied Today
            </div>
            <div className="font-mono-tabular mt-0.5 text-lg font-semibold text-[var(--text-primary)]">
              {formatDurationShort(dlStudiedSec)}{" "}
              <span className="text-xs font-normal text-[var(--text-muted)]">
                / {dlTargetMin}m ({dailyPct}%)
              </span>
            </div>
          </div>
        }
      />

      {/* Daily Progress Strip */}
      <div className="tracker-card p-4">
        <div className="mb-2 flex items-center justify-between text-xs">
          <span className="font-medium text-[var(--text-secondary)]">
            Daily Deep Learning Progress
          </span>
          <span className="font-mono-tabular font-semibold text-[var(--text-primary)]">
            {dailyPct}%
          </span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
          <div
            className={`h-full rounded-full transition-all duration-300 ${meta.barClass}`}
            style={{ width: `${dailyPct}%` }}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {session1 && (
          <SessionChecklistCard
            task={session1}
            timerKey="dl_s1"
            sessionBadge={`Session 1 · ${session1.target_minutes}m`}
            completeLabel="Complete Session 1"
          />
        )}
        {session2 && (
          <SessionChecklistCard
            task={session2}
            timerKey="dl_s2"
            sessionBadge={`Session 2 · ${session2.target_minutes}m`}
            completeLabel="Complete Session 2"
          />
        )}
      </div>

      {/* Manual Course Progress Tracker */}
      <div className="tracker-card p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
              Playlist Progress Log (Manual)
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Manually record your last completed CampusX video. Nothing is auto-marked.
            </p>
          </div>
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-1.5 text-right">
            <div className="font-mono-tabular text-sm font-semibold text-[var(--text-primary)]">
              {highestVideo} / 84 videos
            </div>
            <div className="text-[11px] text-violet-600 dark:text-violet-400">
              {pct}% completed
            </div>
          </div>
        </div>

        <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
          <div
            className="h-full rounded-full bg-violet-500 transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>

        <form onSubmit={handleAddVideo} className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <div>
            <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
              Video # (1–84)
            </label>
            <input
              type="number"
              min={1}
              max={84}
              value={videoNumber}
              onChange={(e) => setVideoNumber(e.target.value)}
              placeholder="e.g. 14"
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-violet-500 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
              Video Title
            </label>
            <input
              type="text"
              value={videoTitle}
              onChange={(e) => setVideoTitle(e.target.value)}
              placeholder="Enter video title"
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-violet-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
              Completion Date
            </label>
            <input
              type="date"
              value={completionDate}
              onChange={(e) => setCompletionDate(e.target.value)}
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-violet-500 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-3">
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional notes"
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-violet-500 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="btn-press inline-flex items-center justify-center gap-1.5 rounded-xl bg-violet-600 px-3 py-2 text-xs font-medium text-white transition hover:bg-violet-500 disabled:opacity-60"
          >
            <Plus className="h-3.5 w-3.5" />
            {submitting ? "Adding..." : "Log Video"}
          </button>
        </form>

        {errorMsg && <p className="text-xs text-rose-500">{errorMsg}</p>}

        {courseData && courseData.entries.length > 0 ? (
          <div className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)] pt-2">
            {courseData.entries.map((entry) => (
              <div
                key={entry.id}
                className="flex items-center justify-between gap-3 py-2.5 text-xs"
              >
                <div className="min-w-0">
                  <span className="font-mono-tabular rounded-md bg-violet-500/12 px-1.5 py-0.5 font-semibold text-violet-600 dark:text-violet-400">
                    #{entry.video_number}
                  </span>{" "}
                  <span className="ml-1.5 font-medium text-[var(--text-primary)]">
                    {entry.video_title || "Untitled video"}
                  </span>
                  {entry.notes && (
                    <span className="ml-2 text-[var(--text-muted)]">· {entry.notes}</span>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <span className="text-[var(--text-muted)]">
                    {formatDisplayDate(entry.completion_date)}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleDeleteVideo(entry.id)}
                    className="btn-press rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-rose-500/10 hover:text-rose-500"
                    title="Delete entry"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            illustration={<EmptyEntriesIllustration className="h-16 w-20" />}
            title="No videos logged yet"
            description="Record the CampusX video number and title whenever you finish a lecture."
          />
        )}
      </div>
    </div>
  );
};
