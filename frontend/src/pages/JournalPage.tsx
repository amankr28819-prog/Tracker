import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  BookOpenText,
  CalendarDays,
  Download,
  Edit3,
  Lightbulb,
  PenLine,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  StickyNote,
  Trash2,
  X,
} from "lucide-react";
import { api } from "../api";
import { ConfirmModal } from "../components/ConfirmModal";
import { EmptyState, PageHeader, PageSkeleton } from "../components/ui/Feedback";
import { EmptyJournalIllustration } from "../components/ui/Illustrations";
import { useStudy } from "../context/StudyContext";
import type { JournalEntry } from "../types";
import { formatDisplayDate } from "../utils/time";

export const JournalPage: React.FC = () => {
  const { dayData, refreshDay } = useStudy();
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQ, setSearchQ] = useState("");
  const [dateFilter, setDateFilter] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<JournalEntry | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<JournalEntry | null>(null);

  // Form fields
  const [entryDate, setEntryDate] = useState("");
  const [studiedText, setStudiedText] = useState("");
  const [understoodText, setUnderstoodText] = useState("");
  const [difficultText, setDifficultText] = useState("");
  const [reviseText, setReviseText] = useState("");
  const [improveText, setImproveText] = useState("");
  const [generalNotes, setGeneralNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const loadEntries = async () => {
    setLoading(true);
    try {
      const res = await api.getJournal({
        q: searchQ || undefined,
        date: dateFilter || undefined,
      });
      setEntries(res.entries);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadEntries();
  }, [searchQ, dateFilter]);

  const openNewForm = () => {
    setEditing(null);
    setEntryDate(dayData?.today || "2026-12-03");
    setStudiedText("");
    setUnderstoodText("");
    setDifficultText("");
    setReviseText("");
    setImproveText("");
    setGeneralNotes("");
    setFormOpen(true);
  };

  const openEditForm = (entry: JournalEntry) => {
    setEditing(entry);
    setEntryDate(entry.entry_date);
    setStudiedText(entry.studied_text);
    setUnderstoodText(entry.understood_text);
    setDifficultText(entry.difficult_text);
    setReviseText(entry.revise_text);
    setImproveText(entry.improve_text);
    setGeneralNotes(entry.general_notes);
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        entry_date: entryDate || dayData?.today || "2026-12-03",
        studied_text: studiedText,
        understood_text: understoodText,
        difficult_text: difficultText,
        revise_text: reviseText,
        improve_text: improveText,
        general_notes: generalNotes,
      };
      if (editing) {
        await api.updateJournal(editing.id, payload);
      } else {
        await api.addJournal(payload);
      }
      setFormOpen(false);
      setEditing(null);
      await Promise.all([loadEntries(), refreshDay()]);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Reflections"
        icon={
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-indigo-500/20 bg-indigo-500/10 text-indigo-500">
            <BookOpenText className="h-5 w-5" />
          </div>
        }
        title="Study Journal"
        description="Distraction-free daily reflection log linked to your study dates."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => api.downloadExport("journal_json", "tracker_journal_entries.json")}
              className="btn-press inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            >
              <Download className="h-3.5 w-3.5" />
              Export Journal
            </button>
            <button
              type="button"
              onClick={openNewForm}
              className="btn-press inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white shadow-xs hover:bg-indigo-500"
            >
              <Plus className="h-3.5 w-3.5" />
              New Journal Entry
            </button>
          </div>
        }
      />

      {/* Search & Date Filter */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="text"
            value={searchQ}
            onChange={(e) => setSearchQ(e.target.value)}
            placeholder="Search journal entries..."
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-2 pl-9 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-indigo-500 focus:outline-none"
          />
        </div>
        <div className="flex items-center gap-2">
          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-indigo-500 focus:outline-none"
          />
          {dateFilter && (
            <button
              type="button"
              onClick={() => setDateFilter("")}
              className="btn-press rounded-xl border border-[var(--border-subtle)] px-2.5 py-2 text-xs text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {/* Inline Distraction-Free Writer Modal/Card */}
      {formOpen && (
        <form
          onSubmit={handleSave}
          className="tracker-card animate-modal-enter border-[var(--border-strong)] p-5 space-y-4 shadow-sm"
        >
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
            <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
              {editing ? "Edit Journal Entry" : "New Reflection Entry"}
            </h2>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="btn-press rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="max-w-xs">
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
              Date
            </label>
            <input
              type="date"
              value={entryDate}
              onChange={(e) => setEntryDate(e.target.value)}
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-1.5 text-xs text-[var(--text-primary)]"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                What I studied
              </label>
              <textarea
                rows={3}
                value={studiedText}
                onChange={(e) => setStudiedText(e.target.value)}
                placeholder="Topics, problems, or lectures covered..."
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-2.5 text-xs text-[var(--text-primary)] focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                What I understood
              </label>
              <textarea
                rows={3}
                value={understoodText}
                onChange={(e) => setUnderstoodText(e.target.value)}
                placeholder="Core concepts that clicked today..."
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-2.5 text-xs text-[var(--text-primary)] focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                What I found difficult
              </label>
              <textarea
                rows={3}
                value={difficultText}
                onChange={(e) => setDifficultText(e.target.value)}
                placeholder="Edge cases, bugs, or concepts that felt tricky..."
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-2.5 text-xs text-[var(--text-primary)] focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                What I need to revise
              </label>
              <textarea
                rows={3}
                value={reviseText}
                onChange={(e) => setReviseText(e.target.value)}
                placeholder="Items to revisit in the next few days..."
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-2.5 text-xs text-[var(--text-primary)] focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                What I want to improve tomorrow
              </label>
              <textarea
                rows={2}
                value={improveText}
                onChange={(e) => setImproveText(e.target.value)}
                placeholder="Execution habits, focus, pacing..."
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-2.5 text-xs text-[var(--text-primary)] focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                General notes
              </label>
              <textarea
                rows={2}
                value={generalNotes}
                onChange={(e) => setGeneralNotes(e.target.value)}
                placeholder="Any extra thoughts..."
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-2.5 text-xs text-[var(--text-primary)] focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="btn-press rounded-xl border border-[var(--border-subtle)] px-3.5 py-2 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="btn-press rounded-xl bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-60"
            >
              {saving ? "Saving..." : editing ? "Save Changes" : "Save Entry"}
            </button>
          </div>
        </form>
      )}

      {/* Entries List */}
      {loading ? (
        <PageSkeleton cards={2} />
      ) : entries.length === 0 ? (
        <EmptyState
          illustration={<EmptyJournalIllustration className="h-20 w-24" />}
          title="No journal entries yet"
          description="Write a reflection on what you studied, understood, and want to revise next."
          action={
            <button
              type="button"
              onClick={openNewForm}
              className="btn-press inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-500"
            >
              <Plus className="h-3.5 w-3.5" />
              Write First Entry
            </button>
          }
        />
      ) : (
        <div className="space-y-4">
          {entries.map((entry) => (
            <div
              key={entry.id}
              className="tracker-card tracker-card-interactive p-5 space-y-3"
            >
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2.5">
                <div className="flex items-center gap-2 font-display text-sm font-semibold text-[var(--text-primary)]">
                  <CalendarDays className="h-4 w-4 text-violet-500" />
                  <span>{formatDisplayDate(entry.entry_date)}</span>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => openEditForm(entry)}
                    className="btn-press rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                    title="Edit entry"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(entry)}
                    className="btn-press rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-rose-500/10 hover:text-rose-500"
                    title="Delete entry"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 text-xs md:grid-cols-2">
                {entry.studied_text && (
                  <div className="rounded-xl bg-[var(--bg-subtle)]/45 p-3">
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      <PenLine className="h-3 w-3 text-indigo-500" />
                      What I studied
                    </div>
                    <p className="mt-1 whitespace-pre-wrap leading-relaxed text-[var(--text-primary)]">
                      {entry.studied_text}
                    </p>
                  </div>
                )}
                {entry.understood_text && (
                  <div className="rounded-xl bg-[var(--bg-subtle)]/45 p-3">
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      <Lightbulb className="h-3 w-3 text-emerald-500" />
                      What I understood
                    </div>
                    <p className="mt-1 whitespace-pre-wrap leading-relaxed text-[var(--text-primary)]">
                      {entry.understood_text}
                    </p>
                  </div>
                )}
                {entry.difficult_text && (
                  <div className="rounded-xl bg-[var(--bg-subtle)]/45 p-3">
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      <AlertCircle className="h-3 w-3 text-amber-500" />
                      What I found difficult
                    </div>
                    <p className="mt-1 whitespace-pre-wrap leading-relaxed text-[var(--text-primary)]">
                      {entry.difficult_text}
                    </p>
                  </div>
                )}
                {entry.revise_text && (
                  <div className="rounded-xl bg-[var(--bg-subtle)]/45 p-3">
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      <RotateCcw className="h-3 w-3 text-cyan-500" />
                      What I need to revise
                    </div>
                    <p className="mt-1 whitespace-pre-wrap leading-relaxed text-[var(--text-primary)]">
                      {entry.revise_text}
                    </p>
                  </div>
                )}
                {entry.improve_text && (
                  <div className="rounded-xl bg-[var(--bg-subtle)]/45 p-3">
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      <Sparkles className="h-3 w-3 text-violet-500" />
                      Improve tomorrow
                    </div>
                    <p className="mt-1 whitespace-pre-wrap leading-relaxed text-[var(--text-primary)]">
                      {entry.improve_text}
                    </p>
                  </div>
                )}
                {entry.general_notes && (
                  <div className="rounded-xl bg-[var(--bg-subtle)]/45 p-3">
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      <StickyNote className="h-3 w-3 text-sky-500" />
                      General notes
                    </div>
                    <p className="mt-1 whitespace-pre-wrap leading-relaxed text-[var(--text-primary)]">
                      {entry.general_notes}
                    </p>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Journal Entry?"
        variant="danger"
        description={
          deleteTarget
            ? `Delete your journal reflection from ${formatDisplayDate(deleteTarget.entry_date)}? This cannot be undone.`
            : ""
        }
        confirmLabel="Delete Entry"
        onConfirm={async () => {
          if (!deleteTarget) return;
          const id = deleteTarget.id;
          setDeleteTarget(null);
          await api.deleteJournal(id);
          await Promise.all([loadEntries(), refreshDay()]);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
