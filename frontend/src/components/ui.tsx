"use client";

import React, { useEffect, useState } from "react";

export function Card({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 shadow-sm ${className}`}
    >
      {children}
    </div>
  );
}

export function Badge({
  children,
  variant = "default",
}: {
  children: React.ReactNode;
  variant?: "default" | "success" | "warning" | "danger";
}) {
  const styles = {
    default: "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
    success: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
    warning: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
    danger: "bg-rose-500/15 text-rose-600 dark:text-rose-400",
  }[variant];
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${styles}`}>
      {children}
    </span>
  );
}

export function Skeleton({ className = "h-24 w-full" }: { className?: string }) {
  return <div className={`animate-pulse rounded-lg bg-zinc-200 dark:bg-zinc-800 ${className}`} />;
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-300 dark:border-zinc-800 p-10 text-center">
      <h3 className="text-base font-semibold">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-zinc-500 dark:text-zinc-400">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorBanner({ message }: { message: string }) {
  return (
    <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-600 dark:text-rose-400">
      {message}
    </div>
  );
}

export function LoadingProgressBar({
  label,
  hint = "Please wait, this may take a few seconds...",
}: {
  label: string;
  hint?: string;
}) {
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const start = Date.now();
    const id = window.setInterval(() => {
      setElapsed(Math.floor((Date.now() - start) / 1000));
    }, 500);
    return () => window.clearInterval(id);
  }, []);

  // Asymptotically approach 92% so users see continuous motion while waiting
  const pct = Math.min(92, Math.round(15 + 77 * (1 - Math.exp(-elapsed / 8))));

  return (
    <div className="rounded-xl border border-blue-500/30 bg-blue-500/10 px-4 py-3 space-y-2">
      <div className="flex items-center justify-between gap-3 text-xs">
        <span className="font-medium text-blue-600 dark:text-blue-300">{label}</span>
        <span className="text-zinc-500 dark:text-zinc-400 tabular-nums">{elapsed}s</span>
      </div>
      <div className="h-2 w-full rounded-full bg-blue-950/20 dark:bg-zinc-800 overflow-hidden">
        <div
          className="h-full rounded-full bg-blue-600 transition-all duration-500 ease-out animate-pulse"
          style={{ width: `${pct}%` }}
        />
      </div>
      <div className="text-[11px] text-zinc-500 dark:text-zinc-400">{hint}</div>
    </div>
  );
}
