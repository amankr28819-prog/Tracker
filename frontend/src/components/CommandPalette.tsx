import React, { useEffect, useMemo, useState } from "react";
import { Command, CornerDownLeft, Search, X } from "lucide-react";
import type { NavPage } from "../types";

export interface PaletteAction {
  id: string;
  label: string;
  category: string;
  shortcut?: string;
  onRun: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (page: NavPage) => void;
  onToggleTheme: () => void;
  onOpenExtraStudy: () => void;
  onOpenShortcutsHelp: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  onClose,
  onNavigate,
  onToggleTheme,
  onOpenExtraStudy,
  onOpenShortcutsHelp,
}) => {
  const [query, setQuery] = useState("");
  const [selectedIdx, setSelectedIdx] = useState(0);

  const actions: PaletteAction[] = useMemo(
    () => [
      { id: "nav-dashboard", label: "Go to Dashboard", category: "Navigation", shortcut: "G D", onRun: () => onNavigate("dashboard") },
      { id: "nav-checklist", label: "Go to Daily Checklist", category: "Navigation", shortcut: "G C", onRun: () => onNavigate("checklist") },
      { id: "nav-dsa", label: "Go to DSA Tracker", category: "Subjects", onRun: () => onNavigate("dsa") },
      { id: "nav-dl", label: "Go to Deep Learning", category: "Subjects", onRun: () => onNavigate("deep_learning") },
      { id: "nav-aml", label: "Go to Advanced ML", category: "Subjects", onRun: () => onNavigate("advanced_ml") },
      { id: "nav-sql", label: "Go to SQL Tracker", category: "Subjects", onRun: () => onNavigate("sql") },
      { id: "nav-eng", label: "Go to English Speaking", category: "Subjects", onRun: () => onNavigate("english") },
      { id: "nav-backlog", label: "Go to Backlog", category: "Navigation", onRun: () => onNavigate("backlog") },
      { id: "nav-analytics", label: "Go to Analytics", category: "Navigation", onRun: () => onNavigate("analytics") },
      { id: "nav-heatmap", label: "Go to Study Heatmap", category: "Navigation", onRun: () => onNavigate("heatmap") },
      { id: "nav-calendar", label: "Go to Calendar", category: "Navigation", onRun: () => onNavigate("calendar") },
      { id: "nav-history", label: "Go to History", category: "Navigation", onRun: () => onNavigate("history") },
      { id: "nav-journal", label: "Go to Study Journal", category: "Navigation", onRun: () => onNavigate("journal") },
      { id: "nav-pb", label: "Go to Personal Best", category: "Navigation", onRun: () => onNavigate("personal_best") },
      { id: "nav-coins", label: "Go to Coin History", category: "Navigation", onRun: () => onNavigate("coins") },
      { id: "nav-settings", label: "Go to Settings", category: "Navigation", onRun: () => onNavigate("settings") },
      { id: "act-extra", label: "Add Extra Study Time", category: "Actions", shortcut: "E", onRun: onOpenExtraStudy },
      { id: "act-theme", label: "Toggle Dark / Light Theme", category: "Actions", shortcut: "T", onRun: onToggleTheme },
      { id: "act-help", label: "Show Keyboard Shortcuts", category: "Help", shortcut: "?", onRun: onOpenShortcutsHelp },
    ],
    [onNavigate, onOpenExtraStudy, onToggleTheme, onOpenShortcutsHelp]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter(
      (a) => a.label.toLowerCase().includes(q) || a.category.toLowerCase().includes(q)
    );
  }, [actions, query]);

  useEffect(() => {
    if (open) {
      setQuery("");
      setSelectedIdx(0);
    }
  }, [open]);

  useEffect(() => {
    setSelectedIdx(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIdx((i) => (filtered.length > 0 ? (i + 1) % filtered.length : 0));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIdx((i) =>
          filtered.length > 0 ? (i - 1 + filtered.length) % filtered.length : 0
        );
      } else if (e.key === "Enter" && filtered[selectedIdx]) {
        e.preventDefault();
        filtered[selectedIdx].onRun();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, filtered, selectedIdx, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 px-4 pt-20 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 border-b border-[var(--border-subtle)] px-4 py-3">
          <Search className="h-4 w-4 text-[var(--text-muted)]" />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to a page or run an action..."
            className="flex-1 bg-transparent text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
            aria-label="Close command palette"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto p-1.5">
          {filtered.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-[var(--text-muted)]">
              No matching pages or actions.
            </div>
          ) : (
            filtered.map((item, idx) => {
              const active = idx === selectedIdx;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setSelectedIdx(idx)}
                  onClick={() => {
                    item.onRun();
                    onClose();
                  }}
                  className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs transition ${
                    active
                      ? "bg-[var(--bg-subtle)] text-[var(--text-primary)]"
                      : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Command className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                    <span className="font-medium">{item.label}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] text-[var(--text-muted)]">{item.category}</span>
                    {active && <CornerDownLeft className="h-3 w-3 text-indigo-500" />}
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between border-t border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 px-4 py-2 text-[10px] text-[var(--text-muted)]">
          <span>Use ↑ ↓ and Enter to select</span>
          <span>Esc to close</span>
        </div>
      </div>
    </div>
  );
};

export const ShortcutsHelpModal: React.FC<{ open: boolean; onClose: () => void }> = ({
  open,
  onClose,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const shortcuts = [
    { keys: "Ctrl + K", desc: "Open Command Palette" },
    { keys: "E", desc: "Add Extra Study Time (when not typing)" },
    { keys: "T", desc: "Toggle Dark / Light Theme (when not typing)" },
    { keys: "?", desc: "Show Keyboard Shortcuts (when not typing)" },
    { keys: "Esc", desc: "Close open modals / Exit Focus Mode" },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">
            Keyboard Shortcuts
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-3 space-y-2.5">
          {shortcuts.map((s) => (
            <div key={s.keys} className="flex items-center justify-between text-xs">
              <span className="text-[var(--text-secondary)]">{s.desc}</span>
              <kbd className="rounded border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2 py-0.5 font-mono-tabular text-[11px] font-medium text-[var(--text-primary)]">
                {s.keys}
              </kbd>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
