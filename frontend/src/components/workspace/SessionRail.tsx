"use client";

import React from "react";
import { motion, useReducedMotion } from "motion/react";
import {
  Camera,
  Check,
  Cloud,
  FolderOpen,
  HardDrive,
  SlidersHorizontal,
  Users,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui";
import { ease } from "@/lib/motion";

export type WorkspaceStep = 1 | 2 | 3;

export interface SessionSelfieThumb {
  id: string;
  previewUrl: string;
}

export interface SessionRailProps {
  activeStep: WorkspaceStep;
  step1Done: boolean;
  step2Done: boolean;
  hasResults: boolean;
  hasSearched: boolean;
  onSelectStep: (step: WorkspaceStep) => void;
  folderLabel: string;
  folderProvider: "gdrive" | "onedrive" | "unknown";
  selfies: SessionSelfieThumb[];
  onRemoveSelfie: (id: string) => void;
  strictnessLabel: string;
  strictnessPct: number;
  matchCount: number;
  bestCount: number;
}

export function SessionRail({
  activeStep,
  step1Done,
  step2Done,
  hasResults,
  hasSearched,
  onSelectStep,
  folderLabel,
  folderProvider,
  selfies,
  onRemoveSelfie,
  strictnessLabel,
  strictnessPct,
  matchCount,
  bestCount,
}: SessionRailProps) {
  const reducedMotion = useReducedMotion();

  const steps: Array<{
    num: WorkspaceStep;
    title: string;
    subtitle: string;
    done: boolean;
    clickable: boolean;
    icon: React.ReactNode;
  }> = [
    {
      num: 1,
      title: "Folder",
      subtitle: folderLabel,
      done: step1Done,
      clickable: true,
      icon: <FolderOpen className="h-4 w-4" />,
    },
    {
      num: 2,
      title: "Selfies",
      subtitle:
        selfies.length > 0
          ? `${selfies.length}/5 · ${selfies.length > 1 ? "Group" : "Single"}`
          : "Add 1–5 selfies",
      done: step2Done,
      clickable: step1Done || activeStep >= 2,
      icon: <Camera className="h-4 w-4" />,
    },
    {
      num: 3,
      title: "Matches",
      subtitle:
        hasResults
          ? `${matchCount} photos · ${bestCount} best`
          : hasSearched
          ? "0 matches"
          : "Review & export",
      done: hasResults && activeStep === 3,
      clickable: hasResults || hasSearched || activeStep === 3,
      icon: <Users className="h-4 w-4" />,
    },
  ];

  const progressHeight = activeStep === 1 ? "0%" : activeStep === 2 ? "50%" : "100%";

  return (
    <>
      {/* Mobile sticky compact dot stepper */}
      <div className="lg:hidden sticky top-[3.65rem] z-20 -mx-1 px-1 py-2">
        <div className="glass-card rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-600 text-[11px] font-semibold text-white tabular-nums">
              {activeStep}
            </span>
            <span className="text-xs font-semibold truncate">
              {steps[activeStep - 1]?.title}
            </span>
            <span className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
              · {steps[activeStep - 1]?.subtitle}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0" role="tablist" aria-label="Steps">
            {steps.map((s) => {
              const isCurrent = activeStep === s.num;
              return (
                <button
                  key={s.num}
                  type="button"
                  disabled={!s.clickable}
                  onClick={() => s.clickable && onSelectStep(s.num)}
                  aria-label={`Step ${s.num}: ${s.title}`}
                  aria-current={isCurrent ? "step" : undefined}
                  className={`h-2.5 rounded-full transition-all cursor-pointer disabled:cursor-default ${
                    isCurrent
                      ? "w-6 bg-blue-500"
                      : s.done
                      ? "w-2.5 bg-emerald-500"
                      : "w-2.5 bg-zinc-300 dark:bg-white/20"
                  }`}
                />
              );
            })}
          </div>
        </div>
      </div>

      {/* Desktop sticky Session rail */}
      <aside className="hidden lg:block lg:sticky lg:top-24 space-y-4">
        <div className="glass-card rounded-2xl p-5 space-y-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Session
            </span>
            <Badge variant="info">Step {activeStep} of 3</Badge>
          </div>

          {/* Slim vertical stepper — line strictly behind opaque nodes */}
          <div className="relative pl-1">
            <div
              aria-hidden="true"
              className="absolute left-[19px] top-5 bottom-5 w-0.5 bg-zinc-200 dark:bg-white/10 z-0 overflow-hidden"
            >
              <motion.div
                initial={false}
                animate={{ height: progressHeight }}
                transition={reducedMotion ? { duration: 0 } : { duration: 0.35, ease }}
                className="w-full bg-gradient-to-b from-blue-500 to-emerald-500"
              />
            </div>

            <div className="relative space-y-4">
              {steps.map((s) => {
                const isActive = activeStep === s.num;
                return (
                  <button
                    key={s.num}
                    type="button"
                    disabled={!s.clickable}
                    onClick={() => s.clickable && onSelectStep(s.num)}
                    aria-current={isActive ? "step" : undefined}
                    className={`w-full flex items-center gap-3 text-left rounded-xl p-1.5 -ml-1.5 transition-colors ${
                      isActive
                        ? "bg-blue-500/10"
                        : s.clickable
                        ? "hover:bg-zinc-900/5 dark:hover:bg-white/[0.04] cursor-pointer"
                        : "opacity-50 cursor-not-allowed"
                    }`}
                  >
                    <span
                      className={`relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-xs font-semibold transition-colors ${
                        isActive
                          ? "border-blue-500 bg-blue-600 text-white shadow-sm shadow-blue-600/40"
                          : s.done
                          ? "border-emerald-500 bg-emerald-600 text-white"
                          : "border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-500 dark:text-zinc-400"
                      }`}
                    >
                      {s.done && !isActive ? (
                        <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                      ) : (
                        s.icon
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                        {s.num}. {s.title}
                      </div>
                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                        {s.subtitle}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Live session summary */}
          <div className="pt-4 border-t border-zinc-200/70 dark:border-white/10 space-y-3">
            {/* Folder chip */}
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-zinc-500 dark:text-zinc-400 shrink-0">Folder</span>
              <span className="inline-flex items-center gap-1.5 rounded-full glass-card px-2.5 py-1 text-[11px] font-medium max-w-[190px]">
                {folderProvider === "onedrive" ? (
                  <Cloud className="h-3 w-3 text-sky-500 shrink-0" />
                ) : folderProvider === "gdrive" ? (
                  <HardDrive className="h-3 w-3 text-emerald-500 shrink-0" />
                ) : (
                  <FolderOpen className="h-3 w-3 text-blue-500 shrink-0" />
                )}
                <span className="truncate">{folderLabel}</span>
              </span>
            </div>

            {/* Selfie thumbnails */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-zinc-500 dark:text-zinc-400">Selfies</span>
                <span className="tabular-nums font-medium text-zinc-700 dark:text-zinc-300">
                  {selfies.length}/5
                </span>
              </div>
              {selfies.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {selfies.map((s, idx) => (
                    <div
                      key={s.id}
                      className="relative h-11 w-11 rounded-xl overflow-hidden border border-zinc-200 dark:border-white/15 bg-zinc-900"
                    >
                      <img
                        src={s.previewUrl}
                        alt={`Selfie ${idx + 1}`}
                        className="h-full w-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => onRemoveSelfie(s.id)}
                        aria-label={`Remove selfie ${idx + 1}`}
                        className="absolute top-0.5 right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-black/80 text-white hover:bg-rose-600 transition-colors cursor-pointer"
                      >
                        <X className="h-2.5 w-2.5" />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-zinc-400 dark:text-zinc-500">
                  No selfies added yet
                </p>
              )}
            </div>

            {/* Strictness */}
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-1 text-zinc-500 dark:text-zinc-400">
                <SlidersHorizontal className="h-3 w-3" />
                Strictness
              </span>
              <span className="font-medium tabular-nums text-zinc-800 dark:text-zinc-200">
                {strictnessLabel} · {strictnessPct}%
              </span>
            </div>

            {/* Match count */}
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-zinc-500 dark:text-zinc-400">Matches</span>
              <span className="font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                {hasSearched ? `${matchCount} (${bestCount} best)` : "—"}
              </span>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
