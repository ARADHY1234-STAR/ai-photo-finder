"use client";

import React, { useEffect, useState } from "react";
import { AnimatePresence, motion, type PanInfo } from "motion/react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  X,
} from "lucide-react";
import { api, thumbnailUrl } from "@/lib/api";
import { ease, spring } from "@/lib/motion";
import { confidenceColorClass } from "./PhotoTile";

export interface LightboxPhoto {
  id: string;
  fileName: string;
  confidence?: number | null;
  confidenceLabel?: string;
  subtitle?: string | null;
  layoutId?: string;
}

export interface LightboxProps {
  photos: LightboxPhoto[];
  activeIndex: number | null;
  onClose: () => void;
  onNavigate: (nextIndex: number) => void;
  selectedIds?: Set<string>;
  onToggleSelect?: (id: string) => void;
  onDownloadSingle?: (photo: LightboxPhoto) => Promise<void> | void;
}

export function Lightbox({
  photos,
  activeIndex,
  onClose,
  onNavigate,
  selectedIds,
  onToggleSelect,
  onDownloadSingle,
}: LightboxProps) {
  const [downloading, setDownloading] = useState(false);

  const isOpen = activeIndex !== null && activeIndex >= 0 && activeIndex < photos.length;
  const current = isOpen ? photos[activeIndex] : null;
  const hasPrev = isOpen && activeIndex > 0;
  const hasNext = isOpen && activeIndex < photos.length - 1;

  // Keyboard navigation: Esc, ArrowLeft, ArrowRight
  useEffect(() => {
    if (!isOpen || activeIndex === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "ArrowLeft" && activeIndex > 0) {
        e.preventDefault();
        onNavigate(activeIndex - 1);
      } else if (e.key === "ArrowRight" && activeIndex < photos.length - 1) {
        e.preventDefault();
        onNavigate(activeIndex + 1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, activeIndex, photos.length, onClose, onNavigate]);

  // Preload neighbor images
  useEffect(() => {
    if (!isOpen || activeIndex === null) return;
    const neighbors = [photos[activeIndex - 1], photos[activeIndex + 1]].filter(
      (p): p is LightboxPhoto => Boolean(p)
    );
    neighbors.forEach((p) => {
      const img = new window.Image();
      img.src = thumbnailUrl(p.id);
    });
  }, [isOpen, activeIndex, photos]);

  // Lock body scroll while open
  useEffect(() => {
    if (!isOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [isOpen]);

  const handleDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (activeIndex === null) return;
    const threshold = 55;
    if (info.offset.x < -threshold && hasNext) {
      onNavigate(activeIndex + 1);
    } else if (info.offset.x > threshold && hasPrev) {
      onNavigate(activeIndex - 1);
    }
  };

  const handleDownload = async () => {
    if (!current || downloading) return;
    setDownloading(true);
    try {
      if (onDownloadSingle) {
        await onDownloadSingle(current);
      } else {
        const archiveName = `${current.fileName.replace(/\.[^/.]+$/, "") || "photo"}.zip`;
        const blob = await api.downloadZip([current.id], archiveName);
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = archiveName;
        a.click();
        URL.revokeObjectURL(url);
      }
    } finally {
      setDownloading(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && current && activeIndex !== null && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label={current.fileName}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2, ease }}
          className="fixed inset-0 z-50 flex flex-col bg-zinc-950/92 backdrop-blur-xl text-white"
        >
          {/* Top toolbar */}
          <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3 pt-safe border-b border-white/10">
            <div className="min-w-0 flex items-center gap-3">
              <span className="text-xs font-medium text-zinc-400 tabular-nums shrink-0">
                {activeIndex + 1} / {photos.length}
              </span>
              <span className="truncate text-sm font-medium text-zinc-100">
                {current.fileName}
              </span>
              {typeof current.confidence === "number" && (
                <span
                  className={`shrink-0 inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold tabular-nums ${confidenceColorClass(
                    current.confidence
                  )}`}
                >
                  {current.confidenceLabel ?? `${Math.round(current.confidence * 100)}% match`}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {onToggleSelect && (
                <button
                  type="button"
                  onClick={() => onToggleSelect(current.id)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border min-h-[44px] px-3.5 text-xs font-medium transition-colors cursor-pointer ${
                    selectedIds?.has(current.id)
                      ? "border-blue-500 bg-blue-600 text-white"
                      : "border-white/15 bg-white/5 text-zinc-200 hover:bg-white/10"
                  }`}
                >
                  <Check className="h-4 w-4" />
                  <span>{selectedIds?.has(current.id) ? "Selected" : "Select"}</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleDownload}
                disabled={downloading}
                aria-label="Download photo"
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 min-h-[44px] px-3.5 text-xs font-medium text-zinc-200 hover:bg-white/10 disabled:opacity-50 transition-colors cursor-pointer"
              >
                {downloading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Download className="h-4 w-4" />
                )}
                <span className="hidden sm:inline">Download</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close lightbox"
                className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-zinc-200 hover:bg-white/15 transition-colors cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* Center image stage */}
          <div
            onClick={onClose}
            className="relative flex-1 flex items-center justify-center p-4 sm:p-10 overflow-hidden select-none"
          >
            {hasPrev && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onNavigate(activeIndex - 1);
                }}
                aria-label="Previous photo"
                className="hidden sm:flex absolute left-4 z-10 h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-black/50 backdrop-blur-md text-white hover:bg-black/75 transition-colors cursor-pointer"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
            )}

            <motion.div
              key={current.id}
              drag="x"
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={0.22}
              onDragEnd={handleDragEnd}
              onClick={(e) => e.stopPropagation()}
              className="relative max-h-full max-w-full flex items-center justify-center cursor-grab active:cursor-grabbing"
            >
              <motion.img
                layoutId={current.layoutId ?? `photo-tile-${current.id}`}
                transition={spring}
                src={thumbnailUrl(current.id)}
                alt={current.fileName}
                className="max-h-[76vh] max-w-[92vw] sm:max-w-[82vw] rounded-2xl object-contain shadow-2xl shadow-black/60"
              />
            </motion.div>

            {hasNext && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onNavigate(activeIndex + 1);
                }}
                aria-label="Next photo"
                className="hidden sm:flex absolute right-4 z-10 h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-black/50 backdrop-blur-md text-white hover:bg-black/75 transition-colors cursor-pointer"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            )}
          </div>

          {/* Bottom mobile controls + swipe hint */}
          <div className="flex items-center justify-between gap-4 px-4 py-3 pb-safe border-t border-white/10 text-xs text-zinc-400">
            <button
              type="button"
              disabled={!hasPrev}
              onClick={() => hasPrev && onNavigate(activeIndex - 1)}
              className="sm:hidden inline-flex items-center gap-1 rounded-xl border border-white/10 px-3 min-h-[44px] disabled:opacity-30"
            >
              <ChevronLeft className="h-4 w-4" /> Prev
            </button>
            <div className="mx-auto text-center truncate">
              {current.subtitle ? current.subtitle : "Use arrow keys or swipe to browse"}
            </div>
            <button
              type="button"
              disabled={!hasNext}
              onClick={() => hasNext && onNavigate(activeIndex + 1)}
              className="sm:hidden inline-flex items-center gap-1 rounded-xl border border-white/10 px-3 min-h-[44px] disabled:opacity-30"
            >
              Next <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
