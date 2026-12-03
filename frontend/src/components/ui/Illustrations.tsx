import React from "react";

export const StudyHeroIllustration: React.FC<{ className?: string }> = ({
  className = "h-24 w-28",
}) => (
  <svg
    viewBox="0 0 140 110"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    {/* Soft ambient orbit */}
    <circle
      cx="70"
      cy="55"
      r="44"
      stroke="currentColor"
      strokeOpacity="0.12"
      strokeWidth="1.25"
      strokeDasharray="4 4"
    />
    {/* Notebook Base */}
    <rect
      x="30"
      y="28"
      width="56"
      height="62"
      rx="8"
      fill="var(--bg-subtle)"
      stroke="var(--border-strong)"
      strokeWidth="1.5"
    />
    <path
      d="M40 43H74M40 53H68M40 63H62"
      stroke="var(--text-muted)"
      strokeOpacity="0.55"
      strokeWidth="2"
      strokeLinecap="round"
    />
    {/* Floating Progress Card */}
    <rect
      x="68"
      y="18"
      width="46"
      height="34"
      rx="7"
      fill="var(--bg-surface)"
      stroke="var(--border-strong)"
      strokeWidth="1.5"
    />
    <path
      d="M77 40L85 33L92 37L104 26"
      stroke="#6366f1"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <circle cx="104" cy="26" r="2.8" fill="#10b981" />
    {/* Minimalist Spark / Focus Check */}
    <circle
      cx="94"
      cy="76"
      r="16"
      fill="var(--bg-surface)"
      stroke="#10b981"
      strokeOpacity="0.45"
      strokeWidth="1.5"
    />
    <path
      d="M87.5 76L92 80.5L101 71.5"
      stroke="#10b981"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const EmptyBacklogIllustration: React.FC<{ className?: string }> = ({
  className = "h-20 w-24",
}) => (
  <svg
    viewBox="0 0 120 96"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <rect
      x="22"
      y="24"
      width="76"
      height="54"
      rx="10"
      fill="var(--bg-subtle)"
      stroke="var(--border-strong)"
      strokeWidth="1.5"
    />
    <path
      d="M22 52H42L48 61H72L78 52H98"
      stroke="var(--border-strong)"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <circle cx="60" cy="34" r="13" fill="var(--bg-surface)" stroke="#10b981" strokeWidth="1.5" />
    <path
      d="M54.5 34L58.5 38L66 30"
      stroke="#10b981"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const EmptyJournalIllustration: React.FC<{ className?: string }> = ({
  className = "h-20 w-24",
}) => (
  <svg
    viewBox="0 0 120 96"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M24 22C24 19.7909 25.7909 18 28 18H56C58.2091 18 60 19.7909 60 22V76C60 76 52 72 42 72C32 72 24 76 24 76V22Z"
      fill="var(--bg-subtle)"
      stroke="var(--border-strong)"
      strokeWidth="1.5"
    />
    <path
      d="M96 22C96 19.7909 94.2091 18 92 18H64C61.7909 18 60 19.7909 60 22V76C60 76 68 72 78 72C88 72 96 76 96 76V22Z"
      fill="var(--bg-surface)"
      stroke="var(--border-strong)"
      strokeWidth="1.5"
    />
    <path
      d="M34 32H50M34 42H48M70 32H86M70 42H84"
      stroke="var(--text-muted)"
      strokeOpacity="0.6"
      strokeWidth="1.8"
      strokeLinecap="round"
    />
    <path
      d="M77 61L89 49L93 53L81 65L75 67L77 61Z"
      fill="#6366f1"
      fillOpacity="0.18"
      stroke="#6366f1"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
  </svg>
);

export const EmptyEntriesIllustration: React.FC<{ className?: string }> = ({
  className = "h-20 w-24",
}) => (
  <svg
    viewBox="0 0 120 96"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <rect
      x="24"
      y="20"
      width="72"
      height="56"
      rx="10"
      fill="var(--bg-subtle)"
      stroke="var(--border-strong)"
      strokeWidth="1.5"
    />
    <circle cx="48" cy="48" r="14" fill="var(--bg-surface)" stroke="#6366f1" strokeWidth="1.5" />
    <path
      d="M48 41V48L53 51"
      stroke="#6366f1"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M70 40H86M70 49H82M70 58H78"
      stroke="var(--text-muted)"
      strokeOpacity="0.6"
      strokeWidth="1.8"
      strokeLinecap="round"
    />
  </svg>
);
