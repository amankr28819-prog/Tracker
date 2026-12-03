import React from "react";

interface PageHeaderProps {
  title: string;
  description?: string;
  eyebrow?: string;
  icon?: React.ReactNode;
  actions?: React.ReactNode;
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  description,
  eyebrow,
  icon,
  actions,
}) => (
  <div className="flex flex-col gap-4 border-b border-[var(--border-subtle)] pb-5 sm:flex-row sm:items-end sm:justify-between">
    <div className="flex items-start gap-3.5">
      {icon && <div className="mt-0.5 shrink-0">{icon}</div>}
      <div>
        {eyebrow && (
          <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            {eyebrow}
          </div>
        )}
        <h1 className="font-display text-xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-2xl">
          {title}
        </h1>
        {description && (
          <p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-[var(--text-secondary)]">
            {description}
          </p>
        )}
      </div>
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
  </div>
);

interface EmptyStateProps {
  illustration?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  illustration,
  title,
  description,
  action,
}) => (
  <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] px-6 py-10 text-center">
    {illustration && <div className="mb-3">{illustration}</div>}
    <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">{title}</h3>
    {description && (
      <p className="mt-1 max-w-md text-xs leading-relaxed text-[var(--text-secondary)]">
        {description}
      </p>
    )}
    {action && <div className="mt-4">{action}</div>}
  </div>
);

export const PageSkeleton: React.FC<{ cards?: number }> = ({ cards = 3 }) => (
  <div className="space-y-6">
    <div className="border-b border-[var(--border-subtle)] pb-5 space-y-2.5">
      <div className="h-6 w-48 rounded-md bg-[var(--bg-subtle)] animate-skeleton" />
      <div className="h-3.5 w-80 max-w-full rounded-md bg-[var(--bg-subtle)] animate-skeleton" />
    </div>
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: cards }).map((_, i) => (
        <div
          key={i}
          className="h-32 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3"
        >
          <div className="h-3.5 w-28 rounded bg-[var(--bg-subtle)] animate-skeleton" />
          <div className="h-7 w-20 rounded bg-[var(--bg-subtle)] animate-skeleton" />
          <div className="h-2.5 w-full rounded bg-[var(--bg-subtle)] animate-skeleton" />
        </div>
      ))}
    </div>
    <div className="h-56 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3">
      <div className="h-4 w-40 rounded bg-[var(--bg-subtle)] animate-skeleton" />
      <div className="h-3 w-full rounded bg-[var(--bg-subtle)] animate-skeleton" />
      <div className="h-3 w-5/6 rounded bg-[var(--bg-subtle)] animate-skeleton" />
      <div className="h-3 w-4/6 rounded bg-[var(--bg-subtle)] animate-skeleton" />
    </div>
  </div>
);
