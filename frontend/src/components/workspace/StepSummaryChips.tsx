"use client";

import React from "react";
import { Camera, CheckCircle2, FolderOpen, Pencil } from "lucide-react";
import { Button } from "@/components/ui";
import type { WorkspaceStep } from "./SessionRail";

export interface StepSummaryChipsProps {
  activeStep: WorkspaceStep;
  step1Done: boolean;
  step2Done: boolean;
  folderSummary: string;
  selfieCount: number;
  strictnessLabel: string;
  onEditStep: (step: WorkspaceStep) => void;
}

export function StepSummaryChips({
  activeStep,
  step1Done,
  step2Done,
  folderSummary,
  selfieCount,
  strictnessLabel,
  onEditStep,
}: StepSummaryChipsProps) {
  const showStep1Chip = activeStep > 1 && step1Done;
  const showStep2Chip = activeStep > 2 && step2Done;

  if (!showStep1Chip && !showStep2Chip) return null;

  return (
    <div className="flex flex-wrap items-center gap-2.5 mb-4">
      {showStep1Chip && (
        <div className="glass-card rounded-full pl-3 pr-1.5 py-1 flex items-center gap-2 text-xs">
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
          <FolderOpen className="h-3.5 w-3.5 text-zinc-500 dark:text-zinc-400 shrink-0" />
          <span className="font-medium truncate max-w-[200px]">{folderSummary}</span>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onEditStep(1)}
            icon={<Pencil className="h-3 w-3" />}
            className="min-h-[28px] px-2 py-0.5 rounded-full text-[11px]"
          >
            Edit
          </Button>
        </div>
      )}

      {showStep2Chip && (
        <div className="glass-card rounded-full pl-3 pr-1.5 py-1 flex items-center gap-2 text-xs">
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
          <Camera className="h-3.5 w-3.5 text-zinc-500 dark:text-zinc-400 shrink-0" />
          <span className="font-medium tabular-nums">
            {selfieCount} {selfieCount === 1 ? "selfie" : "selfies"} · {strictnessLabel}
          </span>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onEditStep(2)}
            icon={<Pencil className="h-3 w-3" />}
            className="min-h-[28px] px-2 py-0.5 rounded-full text-[11px]"
          >
            Edit
          </Button>
        </div>
      )}
    </div>
  );
}
