import React from "react";
import {
  BrainCircuit,
  Code2,
  Cpu,
  Database,
  Layers,
  MessageSquareQuote,
} from "lucide-react";
import type { NavPage } from "../../types";

export interface SubjectVisualMeta {
  key: string;
  label: string;
  page?: NavPage;
  defaultTimerKey: string;
  icon: React.ComponentType<{ className?: string }>;
  hex: string;
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
  barClass: string;
  ringColor: string;
  tagline: string;
}

export const SUBJECT_META: Record<string, SubjectVisualMeta> = {
  dsa: {
    key: "dsa",
    label: "DSA",
    page: "dsa",
    defaultTimerKey: "dsa",
    icon: Code2,
    hex: "#6366f1",
    badgeBg: "bg-indigo-500/12",
    badgeText: "text-indigo-600 dark:text-indigo-400",
    badgeBorder: "border-indigo-500/25",
    barClass: "bg-indigo-500",
    ringColor: "#6366f1",
    tagline: "Algorithms, LeetCode patterns & revision",
  },
  deep_learning: {
    key: "deep_learning",
    label: "Deep Learning",
    page: "deep_learning",
    defaultTimerKey: "dl_s1",
    icon: BrainCircuit,
    hex: "#8b5cf6",
    badgeBg: "bg-violet-500/12",
    badgeText: "text-violet-600 dark:text-violet-400",
    badgeBorder: "border-violet-500/25",
    barClass: "bg-violet-500",
    ringColor: "#8b5cf6",
    tagline: "CampusX 100 Days playlist & neural architectures",
  },
  advanced_ml: {
    key: "advanced_ml",
    label: "Advanced ML",
    page: "advanced_ml",
    defaultTimerKey: "advanced_ml",
    icon: Cpu,
    hex: "#06b6d4",
    badgeBg: "bg-cyan-500/12",
    badgeText: "text-cyan-700 dark:text-cyan-400",
    badgeBorder: "border-cyan-500/25",
    barClass: "bg-cyan-500",
    ringColor: "#06b6d4",
    tagline: "Focused modeling, math & ML theory",
  },
  sql: {
    key: "sql",
    label: "SQL",
    page: "sql",
    defaultTimerKey: "sql_s1",
    icon: Database,
    hex: "#10b981",
    badgeBg: "bg-emerald-500/12",
    badgeText: "text-emerald-700 dark:text-emerald-400",
    badgeBorder: "border-emerald-500/25",
    barClass: "bg-emerald-500",
    ringColor: "#10b981",
    tagline: "Two 45m daily query sessions until Jan 8",
  },
  english: {
    key: "english",
    label: "English Speaking",
    page: "english",
    defaultTimerKey: "english",
    icon: MessageSquareQuote,
    hex: "#f97316",
    badgeBg: "bg-orange-500/12",
    badgeText: "text-orange-600 dark:text-orange-400",
    badgeBorder: "border-orange-500/25",
    barClass: "bg-orange-500",
    ringColor: "#f97316",
    tagline: "Daily fluency, articulation & speaking drills",
  },
  other: {
    key: "other",
    label: "Other",
    defaultTimerKey: "dsa",
    icon: Layers,
    hex: "#0ea5e9",
    badgeBg: "bg-sky-500/12",
    badgeText: "text-sky-600 dark:text-sky-400",
    badgeBorder: "border-sky-500/25",
    barClass: "bg-sky-500",
    ringColor: "#0ea5e9",
    tagline: "Additional independent study sessions",
  },
};

export function getSubjectMeta(subjectKey: string): SubjectVisualMeta {
  return SUBJECT_META[subjectKey] || SUBJECT_META.other;
}

export const SubjectIconBadge: React.FC<{
  subjectKey: string;
  size?: "sm" | "md" | "lg";
}> = ({ subjectKey, size = "md" }) => {
  const meta = getSubjectMeta(subjectKey);
  const Icon = meta.icon;
  const sizeClasses =
    size === "sm"
      ? "h-6 w-6 rounded-md"
      : size === "lg"
        ? "h-10 w-10 rounded-xl"
        : "h-8 w-8 rounded-lg";
  const iconClasses =
    size === "sm" ? "h-3.5 w-3.5" : size === "lg" ? "h-5 w-5" : "h-4 w-4";

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center border transition-transform duration-150 ${meta.badgeBg} ${meta.badgeText} ${meta.badgeBorder} ${sizeClasses}`}
    >
      <Icon className={iconClasses} />
    </span>
  );
};
