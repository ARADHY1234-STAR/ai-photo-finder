"use client";

import React from "react";
import { motion, useReducedMotion } from "motion/react";
import { Skeleton } from "@/components/ui";
import { ease } from "@/lib/motion";

export function FolderScanOverlay({
  statusLabel,
  processed,
  total,
  eta,
}: {
  statusLabel: string;
  processed?: number;
  total?: number;
  eta?: string | null;
}) {
  const reducedMotion = useReducedMotion();
  const hasCount = typeof total === "number" && total > 0 && typeof processed === "number";
  const pct = hasCount ? Math.min(100, Math.round((processed / total) * 100)) : null;

  return (
    <div className="glass-card rounded-2xl p-4 space-y-3 overflow-hidden">
      <div className="flex items-center justify-between gap-3 text-xs">
        <span className="font-semibold text-blue-600 dark:text-blue-400">
          {statusLabel}
        </span>
        <div className="flex items-center gap-2 tabular-nums text-zinc-500 dark:text-zinc-400">
          {hasCount && (
            <span className="font-semibold text-zinc-800 dark:text-zinc-100">
              {processed} / {total} ({pct}%)
            </span>
          )}
          {eta && <span>· {eta}</span>}
        </div>
      </div>

      {/* Skeleton mosaic with sweeping radar beam */}
      <div className="relative rounded-xl overflow-hidden border border-zinc-200/80 dark:border-white/10 bg-zinc-100/60 dark:bg-black/30 p-2.5">
        {!reducedMotion && (
          <motion.div
            aria-hidden="true"
            initial={{ x: "-20%" }}
            animate={{ x: "120%" }}
            transition={{ duration: 1.8, repeat: Infinity, ease: "linear" }}
            className="pointer-events-none absolute inset-y-0 left-0 w-24 bg-gradient-to-r from-transparent via-emerald-400/30 to-transparent z-10"
          />
        )}
        <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
          {Array.from({ length: 12 }).map((_, i) => (
            <Skeleton key={i} className="aspect-square w-full rounded-lg" />
          ))}
        </div>
      </div>
    </div>
  );
}

export function FolderScanSuccess({ message }: { message: string }) {
  const reducedMotion = useReducedMotion();

  return (
    <motion.div
      initial={reducedMotion ? false : { opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.25, ease }}
      className="flex items-center gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs font-medium text-emerald-700 dark:text-emerald-300"
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        className="h-5 w-5 shrink-0 text-emerald-500"
      >
        <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="1.75" opacity="0.35" />
        <motion.path
          d="M7.5 12.5l3 3 6-6.5"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={reducedMotion ? { pathLength: 1 } : { pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.45, ease }}
        />
      </svg>
      <span>{message}</span>
    </motion.div>
  );
}

export function MatchingFacesOverlay({
  selfieCount,
}: {
  selfieCount: number;
}) {
  const reducedMotion = useReducedMotion();

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 rounded-xl border border-blue-500/25 bg-blue-500/10 px-4 py-3 text-xs">
        <span className="font-semibold text-blue-600 dark:text-blue-300">
          Scanning faces across your folder ({selfieCount}{" "}
          {selfieCount === 1 ? "selfie" : "selfies"})…
        </span>
        <span className="text-zinc-500 dark:text-zinc-400">
          First search may take ~10–20s to warm up
        </span>
      </div>

      <div className="relative rounded-2xl overflow-hidden p-1">
        {!reducedMotion && (
          <motion.div
            aria-hidden="true"
            initial={{ x: "-20%" }}
            animate={{ x: "120%" }}
            transition={{ duration: 1.9, repeat: Infinity, ease: "linear" }}
            className="pointer-events-none absolute inset-y-0 left-0 w-32 bg-gradient-to-r from-transparent via-blue-400/25 to-transparent z-10"
          />
        )}
        <div className="grid gap-4 grid-cols-2 sm:grid-cols-3 md:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="glass-card rounded-2xl overflow-hidden"
            >
              <Skeleton className="aspect-square w-full rounded-none" />
              <div className="p-3 flex items-center justify-between gap-2">
                <Skeleton className="h-3 w-24 rounded-md" />
                <Skeleton className="h-4 w-10 rounded-full" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
