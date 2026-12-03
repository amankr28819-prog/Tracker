import React, { useEffect, useState } from "react";
import { Plus, Save, X } from "lucide-react";
import { api } from "../api";
import type { ExtraStudySubject, ManualStudyEntry } from "../types";

interface ExtraStudyModalProps {
  open: boolean;
  defaultDate: string;
  editingEntry?: ManualStudyEntry | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

const SUBJECT_OPTIONS: Array<{ value: ExtraStudySubject; label: string }> = [
  { value: "dsa", label: "DSA" },
  { value: "deep_learning", label: "Deep Learning" },
  { value: "advanced_ml", label: "Advanced ML" },
  { value: "sql", label: "SQL" },
  { value: "english", label: "English" },
  { value: "other", label: "Other" },
];

export const ExtraStudyModal: React.FC<ExtraStudyModalProps> = ({
  open,
  defaultDate,
  editingEntry,
  onClose,
  onSaved,
}) => {
  const [subjectKey, setSubjectKey] = useState<ExtraStudySubject>("dsa");
  const [durationMode, setDurationMode] = useState<"minutes" | "hm">("minutes");
  const [totalMinutes, setTotalMinutes] = useState("60");
  const [hoursPart, setHoursPart] = useState("1");
  const [minutesPart, setMinutesPart] = useState("0");
  const [studyDate, setStudyDate] = useState(defaultDate);
  const [description, setDescription] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    if (editingEntry) {
      setSubjectKey(editingEntry.subject_key);
      setTotalMinutes(String(editingEntry.duration_minutes));
      setHoursPart(String(Math.floor(editingEntry.duration_minutes / 60)));
      setMinutesPart(String(editingEntry.duration_minutes % 60));
      setStudyDate(editingEntry.study_date);
      setDescription(editingEntry.description || "");
      setNotes(editingEntry.notes || "");
    } else {
      setSubjectKey("dsa");
      setDurationMode("minutes");
      setTotalMinutes("60");
      setHoursPart("1");
      setMinutesPart("0");
      setStudyDate(defaultDate);
      setDescription("");
      setNotes("");
    }
  }, [open, editingEntry, defaultDate]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const computeMinutes = (): number => {
    if (durationMode === "minutes") {
      return Math.max(0, Math.floor(Number(totalMinutes) || 0));
    }
    const h = Math.max(0, Math.floor(Number(hoursPart) || 0));
    const m = Math.max(0, Math.floor(Number(minutesPart) || 0));
    return h * 60 + m;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const mins = computeMinutes();
    if (mins < 1 || mins > 1440) {
      setErrorMsg("Duration must be between 1 and 1440 minutes.");
      return;
    }
    if (!studyDate) {
      setErrorMsg("Please select a date.");
      return;
    }

    setSaving(true);
    setErrorMsg(null);
    try {
      if (editingEntry) {
        await api.updateExtraStudy(editingEntry.id, {
          subject_key: subjectKey,
          duration_minutes: mins,
          study_date: studyDate,
          description,
          notes,
        });
      } else {
        await api.addExtraStudy({
          subject_key: subjectKey,
          duration_minutes: mins,
          study_date: studyDate,
          description,
          notes,
        });
      }
      await onSaved();
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to save extra study entry");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-2xl animate-modal-enter"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              {editingEntry ? "Edit Extra Study Time" : "Add Extra Study Time"}
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Record extra study outside your regular checklist without double counting.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Subject / Category
              </label>
              <select
                value={subjectKey}
                onChange={(e) => setSubjectKey(e.target.value as ExtraStudySubject)}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-indigo-500 focus:outline-none"
              >
                {SUBJECT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Date
              </label>
              <input
                type="date"
                value={studyDate}
                onChange={(e) => setStudyDate(e.target.value)}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-medium text-[var(--text-secondary)]">
                Duration
              </label>
              <div className="flex rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setDurationMode("minutes")}
                  className={`rounded px-2 py-0.5 font-medium ${
                    durationMode === "minutes"
                      ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm"
                      : "text-[var(--text-muted)]"
                  }`}
                >
                  Minutes
                </button>
                <button
                  type="button"
                  onClick={() => setDurationMode("hm")}
                  className={`rounded px-2 py-0.5 font-medium ${
                    durationMode === "hm"
                      ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm"
                      : "text-[var(--text-muted)]"
                  }`}
                >
                  Hours &amp; Min
                </button>
              </div>
            </div>

            {durationMode === "minutes" ? (
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    max={1440}
                    value={totalMinutes}
                    onChange={(e) => setTotalMinutes(e.target.value)}
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 font-mono-tabular text-xs text-[var(--text-primary)] focus:border-indigo-500 focus:outline-none"
                  />
                  <span className="text-xs text-[var(--text-muted)]">minutes</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-[var(--text-muted)]">Quick add:</span>
                  {[15, 30, 45, 60, 90, 120].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setTotalMinutes(String(m))}
                      className={`rounded-md border px-2 py-0.5 text-[11px] font-medium transition ${
                        totalMinutes === String(m)
                          ? "border-indigo-500 bg-indigo-500/10 text-indigo-500"
                          : "border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                      }`}
                    >
                      {m}m
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={0}
                    max={24}
                    value={hoursPart}
                    onChange={(e) => setHoursPart(e.target.value)}
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 font-mono-tabular text-xs text-[var(--text-primary)] focus:border-indigo-500 focus:outline-none"
                  />
                  <span className="text-xs text-[var(--text-muted)]">hrs</span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={0}
                    max={59}
                    value={minutesPart}
                    onChange={(e) => setMinutesPart(e.target.value)}
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 font-mono-tabular text-xs text-[var(--text-primary)] focus:border-indigo-500 focus:outline-none"
                  />
                  <span className="text-xs text-[var(--text-muted)]">min</span>
                </div>
              </div>
            )}
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
              Description (optional)
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. Additional LeetCode practice"
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
              Notes (optional)
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional notes about what you studied..."
              className="w-full resize-none rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-indigo-500 focus:outline-none"
            />
          </div>

          {errorMsg && <p className="text-xs text-red-500">{errorMsg}</p>}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-medium text-white transition hover:bg-indigo-500 disabled:opacity-60"
            >
              {editingEntry ? <Save className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
              {saving ? "Saving..." : editingEntry ? "Save Changes" : "Save Extra Study"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
