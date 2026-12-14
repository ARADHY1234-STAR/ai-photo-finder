"use client";

import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ChevronUp,
  Cloud,
  Download,
  Layers,
  Loader2,
  Trash2,
} from "lucide-react";
import { ease, spring } from "@/lib/motion";

export interface SelectionBarProps {
  selectedCount: number;
  totalCount: number;
  onClear: () => void;
  onSelectAll: () => void;
  onExportDrive?: () => void;
  onExportOneDrive?: () => void;
  onSaveCollection?: () => void;
  onDownloadZip: () => void;
  onDeleteSelected?: () => void;
  exporting?: boolean;
  downloadingZip?: boolean;
}

export function SelectionBar(props: SelectionBarProps) {
  return (
    <AnimatePresence>
      {props.selectedCount > 0 && <SelectionBarContent {...props} />}
    </AnimatePresence>
  );
}

function SelectionBarContent({
  selectedCount,
  totalCount,
  onClear,
  onSelectAll,
  onExportDrive,
  onExportOneDrive,
  onSaveCollection,
  onDownloadZip,
  onDeleteSelected,
  exporting = false,
  downloadingZip = false,
}: SelectionBarProps) {
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const hasExportMenu = Boolean(onExportDrive || onExportOneDrive || onSaveCollection);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && exportMenuOpen) {
        setExportMenuOpen(false);
      }
    };
    const onMouseDown = (e: MouseEvent) => {
      if (
        exportMenuOpen &&
        menuRef.current &&
        !menuRef.current.contains(e.target as Node)
      ) {
        setExportMenuOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("mousedown", onMouseDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("mousedown", onMouseDown);
    };
  }, [exportMenuOpen]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 36 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 36 }}
      transition={spring}
      className="fixed bottom-[4.75rem] md:bottom-5 inset-x-0 z-40 px-3 sm:px-6 pointer-events-none"
    >
          <div className="mx-auto max-w-3xl pointer-events-auto rounded-2xl border border-zinc-200/90 dark:border-white/15 bg-white/92 dark:bg-zinc-900/92 backdrop-blur-xl px-3.5 py-2.5 shadow-2xl shadow-black/20 dark:shadow-black/60 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs sm:text-sm">
              <span className="inline-flex items-center rounded-full bg-blue-600/15 px-2.5 py-1 text-xs font-semibold text-blue-600 dark:text-blue-400 tabular-nums">
                {selectedCount} selected
              </span>
              <button
                type="button"
                onClick={onClear}
                className="rounded-lg px-2.5 min-h-[36px] text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-white/10 transition-colors cursor-pointer"
              >
                Clear
              </button>
              {selectedCount < totalCount && (
                <button
                  type="button"
                  onClick={onSelectAll}
                  className="rounded-lg px-2.5 min-h-[36px] text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-white/10 transition-colors cursor-pointer"
                >
                  Select all
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {hasExportMenu && (
                <div ref={menuRef} className="relative">
                  <button
                    type="button"
                    aria-expanded={exportMenuOpen}
                    aria-haspopup="menu"
                    disabled={exporting}
                    onClick={() => setExportMenuOpen((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 min-h-[40px] text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    {exporting ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Cloud className="h-3.5 w-3.5" />
                    )}
                    <span>Export</span>
                    <ChevronUp
                      className={`h-3.5 w-3.5 transition-transform duration-150 ${
                        exportMenuOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>

                  <AnimatePresence>
                    {exportMenuOpen && (
                      <motion.div
                        role="menu"
                        initial={{ opacity: 0, scale: 0.95, y: 6 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.95, y: 6 }}
                        transition={{ duration: 0.16, ease }}
                        style={{ transformOrigin: "bottom right" }}
                        className="absolute right-0 bottom-full mb-2 w-52 rounded-2xl border border-zinc-200 dark:border-white/10 bg-white/95 dark:bg-zinc-900/95 backdrop-blur-xl p-1.5 shadow-xl shadow-black/20 dark:shadow-black/50"
                      >
                        {onExportDrive && (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setExportMenuOpen(false);
                              onExportDrive();
                            }}
                            className="w-full flex items-center gap-2.5 rounded-xl px-3 min-h-[40px] text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-white/10 transition-colors cursor-pointer text-left"
                          >
                            <Cloud className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                            <span>Export to Drive</span>
                          </button>
                        )}
                        {onExportOneDrive && (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setExportMenuOpen(false);
                              onExportOneDrive();
                            }}
                            className="w-full flex items-center gap-2.5 rounded-xl px-3 min-h-[40px] text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-white/10 transition-colors cursor-pointer text-left"
                          >
                            <Cloud className="h-3.5 w-3.5 text-sky-500 shrink-0" />
                            <span>Export to OneDrive</span>
                          </button>
                        )}
                        {onSaveCollection && (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setExportMenuOpen(false);
                              onSaveCollection();
                            }}
                            className="w-full flex items-center gap-2.5 rounded-xl px-3 min-h-[40px] text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-white/10 transition-colors cursor-pointer text-left"
                          >
                            <Layers className="h-3.5 w-3.5 text-blue-500 shrink-0" />
                            <span>Save Collection</span>
                          </button>
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              )}

              <button
                type="button"
                onClick={onDownloadZip}
                disabled={downloadingZip}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 min-h-[40px] text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50 transition-colors cursor-pointer"
              >
                {downloadingZip ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                <span>Download ZIP</span>
              </button>

              {onDeleteSelected && (
                <button
                  type="button"
                  onClick={onDeleteSelected}
                  aria-label="Delete selected photos"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 min-h-[40px] text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/20 transition-colors cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Delete</span>
                </button>
              )}
        </div>
      </div>
    </motion.div>
  );
}
