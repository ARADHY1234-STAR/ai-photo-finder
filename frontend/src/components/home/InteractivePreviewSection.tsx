"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { RotateCcw, Sparkles, UserCheck } from "lucide-react";
import { Button } from "@/components/ui";
import { Reveal } from "@/components/Reveal";
import { ease } from "@/lib/motion";

const TOTAL_TILES = 24;
const MATCH_INDICES = new Map<number, number>([
  [2, 96],
  [7, 94],
  [11, 91],
  [16, 89],
  [21, 86],
]);

const TILE_GRADIENTS = [
  "from-blue-600/30 to-indigo-900/40",
  "from-emerald-600/25 to-slate-900/40",
  "from-sky-500/25 to-blue-950/40",
  "from-indigo-500/25 to-zinc-900/40",
  "from-teal-500/25 to-slate-900/40",
  "from-blue-500/20 to-emerald-950/40",
];

export function InteractivePreviewSection() {
  const reducedMotion = useReducedMotion();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [phase, setPhase] = useState<"idle" | "scanning" | "done">(
    reducedMotion ? "done" : "idle"
  );
  const [matchedCount, setMatchedCount] = useState(
    reducedMotion ? MATCH_INDICES.size : 0
  );
  const hasPlayedRef = useRef(false);
  const timersRef = useRef<number[]>([]);

  const clearTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  };

  const runSequence = useCallback(() => {
    clearTimers();
    if (reducedMotion) {
      setPhase("done");
      setMatchedCount(MATCH_INDICES.size);
      return;
    }

    setPhase("scanning");
    setMatchedCount(0);

    const matchSteps = [1, 2, 3, 4, 5];
    matchSteps.forEach((count, idx) => {
      const id = window.setTimeout(() => {
        setMatchedCount(count);
      }, 450 + idx * 240);
      timersRef.current.push(id);
    });

    const doneId = window.setTimeout(() => {
      setPhase("done");
    }, 1850);
    timersRef.current.push(doneId);
  }, [reducedMotion]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry?.isIntersecting && !hasPlayedRef.current) {
          hasPlayedRef.current = true;
          runSequence();
        }
      },
      { threshold: 0.3 }
    );

    observer.observe(el);
    return () => {
      observer.disconnect();
      clearTimers();
    };
  }, [runSequence]);

  return (
    <section ref={containerRef} className="py-12 sm:py-20">
      <Reveal>
        <div className="glass-card rounded-3xl p-6 sm:p-8 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400 mb-2">
                <Sparkles className="h-3 w-3" />
                Interactive preview
              </span>
              <h2 className="text-xl sm:text-2xl font-semibold tracking-tight">
                Watch face matching lock onto your photos
              </h2>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={runSequence}
              icon={<RotateCcw className="h-3.5 w-3.5" />}
            >
              Replay
            </Button>
          </div>

          <div className="grid gap-6 lg:grid-cols-12 items-center">
            {/* Left: Selfie Chip + Counter */}
            <div className="lg:col-span-4 space-y-4">
              <div className="glass-card rounded-2xl p-4 flex items-center gap-3.5">
                <div className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 text-white shadow-md shadow-blue-500/30">
                  <UserCheck className="h-6 w-6" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold">Reference selfie</div>
                  <div className="text-xs text-zinc-500 dark:text-zinc-400">
                    Scanning 24 album frames
                  </div>
                </div>
              </div>

              <div className="glass-card rounded-2xl p-4 flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  Matches found
                </span>
                <span className="text-2xl font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                  {matchedCount}
                </span>
              </div>
            </div>

            {/* Right: 4x6 Abstract Tile Grid */}
            <div className="lg:col-span-8 relative rounded-2xl border border-zinc-200/80 dark:border-white/10 bg-zinc-100/70 dark:bg-black/30 p-3 sm:p-4 overflow-hidden">
              {phase === "scanning" && !reducedMotion && (
                <motion.div
                  aria-hidden="true"
                  initial={{ x: "-10%" }}
                  animate={{ x: "110%" }}
                  transition={{ duration: 1.6, ease }}
                  className="pointer-events-none absolute inset-y-0 left-0 w-16 bg-gradient-to-r from-transparent via-emerald-400/35 to-transparent z-20"
                />
              )}

              <div className="grid grid-cols-6 gap-2 sm:gap-2.5">
                {Array.from({ length: TOTAL_TILES }).map((_, idx) => {
                  const confidence = MATCH_INDICES.get(idx);
                  const isMatch = confidence !== undefined;
                  const matchOrder = Array.from(MATCH_INDICES.keys()).indexOf(idx);
                  const lit =
                    isMatch &&
                    (phase === "done" ||
                      (phase === "scanning" && matchedCount > matchOrder));

                  return (
                    <div
                      key={idx}
                      className={`relative aspect-square rounded-lg sm:rounded-xl overflow-hidden bg-gradient-to-br ${
                        TILE_GRADIENTS[idx % TILE_GRADIENTS.length]
                      } border transition-all duration-300 ${
                        lit
                          ? "border-emerald-400 ring-2 ring-emerald-500/40 scale-[1.03]"
                          : "border-zinc-200/60 dark:border-white/10 opacity-75"
                      }`}
                    >
                      {/* Abstract silhouette */}
                      <div className="absolute inset-0 flex flex-col items-center justify-center opacity-35">
                        <div className="h-3 w-3 sm:h-4 sm:w-4 rounded-full bg-white/70" />
                        <div className="mt-1 h-2.5 w-5 sm:h-3 sm:w-7 rounded-t-full bg-white/60" />
                      </div>

                      {lit && confidence && (
                        <motion.span
                          initial={reducedMotion ? false : { opacity: 0, scale: 0.8 }}
                          animate={{ opacity: 1, scale: 1 }}
                          className="absolute bottom-1 right-1 rounded-md bg-emerald-600/95 px-1 py-0.5 text-[9px] sm:text-[10px] font-semibold text-white tabular-nums shadow-sm"
                        >
                          {confidence}%
                        </motion.span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </Reveal>
    </section>
  );
}
