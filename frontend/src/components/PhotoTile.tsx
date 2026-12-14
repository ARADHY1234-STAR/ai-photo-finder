"use client";

import React, { useState } from "react";
import { motion } from "motion/react";
import { Check, Expand } from "lucide-react";
import { thumbnailUrl } from "@/lib/api";
import { spring } from "@/lib/motion";

export function confidenceColorClass(score01: number): string {
  const pct = score01 * 100;
  if (pct >= 70) {
    return "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/25";
  }
  if (pct >= 45) {
    return "bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/25";
  }
  return "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/25";
}

export interface PhotoTileProps {
  id: string;
  fileName: string;
  confidence?: number | null;
  confidenceLabel?: string;
  subtitle?: string | null;
  selected?: boolean;
  selectable?: boolean;
  onToggleSelect?: (id: string) => void;
  onOpenLightbox?: () => void;
  layoutId?: string;
}

export function PhotoTile({
  id,
  fileName,
  confidence,
  confidenceLabel,
  subtitle,
  selected = false,
  selectable = true,
  onToggleSelect,
  onOpenLightbox,
  layoutId,
}: PhotoTileProps) {
  const [loaded, setLoaded] = useState(false);
  const resolvedLayoutId = layoutId ?? `photo-tile-${id}`;

  return (
    <div
      className={`photo-tile-cv group relative rounded-2xl overflow-hidden border bg-white dark:bg-zinc-900/75 transition-[transform,box-shadow,border-color] duration-200 ease-[var(--ease-out-expo)] ${
        selected
          ? "scale-[0.96] border-blue-500 ring-2 ring-blue-500 ring-offset-2 ring-offset-zinc-50 dark:ring-offset-zinc-950 shadow-md shadow-blue-500/15"
          : "border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 hover:shadow-md"
      }`}
    >
      <div className="relative aspect-square bg-zinc-200/70 dark:bg-zinc-900 overflow-hidden">
        {!loaded && (
          <div
            aria-hidden="true"
            className="absolute inset-0 shimmer-surface animate-shimmer bg-zinc-200 dark:bg-zinc-800"
          />
        )}

        <button
          type="button"
          onClick={onOpenLightbox ?? (() => onToggleSelect?.(id))}
          aria-label={`Open ${fileName}`}
          className="block h-full w-full cursor-pointer focus-visible:outline-none"
        >
          <motion.img
            layoutId={resolvedLayoutId}
            src={thumbnailUrl(id)}
            alt={fileName}
            loading="lazy"
            decoding="async"
            onLoad={() => setLoaded(true)}
            className={`h-full w-full object-cover transition-[opacity,filter,transform] duration-500 ease-[var(--ease-out-expo)] group-hover:scale-[1.03] ${
              loaded ? "opacity-100 blur-0" : "opacity-0 blur-sm scale-[1.03]"
            }`}
          />
        </button>

        {/* Subtle gradient overlay on hover */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-black/25 opacity-0 group-hover:opacity-100 transition-opacity duration-200" />

        {/* Expand hint button on bottom-left on hover */}
        {onOpenLightbox && (
          <button
            type="button"
            onClick={onOpenLightbox}
            aria-label={`Inspect ${fileName}`}
            className="hidden sm:flex absolute bottom-2 left-2 h-8 w-8 items-center justify-center rounded-lg bg-black/55 backdrop-blur-md text-white opacity-0 group-hover:opacity-100 transition-opacity duration-150 hover:bg-black/75 cursor-pointer"
          >
            <Expand className="h-3.5 w-3.5" />
          </button>
        )}

        {/* Touch-friendly 44x44 checkbox hit target */}
        {selectable && onToggleSelect && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleSelect(id);
            }}
            aria-pressed={selected}
            aria-label={selected ? `Deselect ${fileName}` : `Select ${fileName}`}
            className={`absolute top-0.5 right-0.5 flex h-11 w-11 items-center justify-center rounded-xl transition-opacity duration-150 cursor-pointer ${
              selected
                ? "opacity-100"
                : "opacity-90 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100"
            }`}
          >
            <span
              className={`flex h-6 w-6 items-center justify-center rounded-full border transition-colors ${
                selected
                  ? "border-blue-500 bg-blue-600 text-white shadow-sm shadow-blue-600/40"
                  : "border-white/70 bg-black/50 backdrop-blur-md text-white hover:bg-black/70"
              }`}
            >
              {selected && (
                <motion.span
                  initial={{ scale: 0.4, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={spring}
                  className="inline-flex"
                >
                  <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                </motion.span>
              )}
            </span>
          </button>
        )}
      </div>

      <div className="px-3 py-2.5 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate text-xs font-medium text-zinc-900 dark:text-zinc-100">
            {fileName}
          </div>
          {subtitle && (
            <div className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
              {subtitle}
            </div>
          )}
        </div>
        {typeof confidence === "number" && (
          <span
            className={`shrink-0 inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold tabular-nums ${confidenceColorClass(
              confidence
            )}`}
          >
            {confidenceLabel ?? `${Math.round(confidence * 100)}%`}
          </span>
        )}
      </div>
    </div>
  );
}
