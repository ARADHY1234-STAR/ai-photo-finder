"use client";

import React from "react";
import { motion, useReducedMotion } from "motion/react";
import {
  Camera,
  FolderUp,
  Lock,
  Sparkles,
  Users,
} from "lucide-react";
import { TiltCard } from "@/components/TiltCard";
import { Reveal } from "@/components/Reveal";

export function BentoFeaturesSection() {
  const reducedMotion = useReducedMotion();

  return (
    <section id="features" className="scroll-mt-24 py-16 sm:py-24">
      <Reveal>
        <div className="text-center max-w-2xl mx-auto mb-12">
          <span className="inline-flex items-center rounded-full border border-blue-500/25 bg-blue-500/10 px-3 py-1 text-xs font-medium text-blue-600 dark:text-blue-400 mb-3">
            Features
          </span>
          <h2 className="text-2xl sm:text-4xl font-semibold tracking-tight">
            Built for finding every moment fast
          </h2>
        </div>
      </Reveal>

      <div className="grid gap-5 md:grid-cols-6">
        {/* 1. Selfie match */}
        <Reveal className="md:col-span-3" delay={0}>
          <TiltCard className="h-full rounded-2xl">
            <div className="glass-card glass-card-interactive rounded-2xl p-6 h-full flex flex-col justify-between">
              <div className="flex items-center justify-between mb-5">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-500/15 text-blue-500">
                  <Camera className="h-5 w-5" />
                </div>
                <motion.div
                  aria-hidden="true"
                  animate={reducedMotion ? undefined : { scale: [1, 1.15, 1], opacity: [0.55, 1, 0.55] }}
                  transition={{ duration: 2.6, repeat: Infinity }}
                  className="h-2.5 w-2.5 rounded-full bg-blue-500"
                />
              </div>
              <div>
                <h3 className="text-lg font-semibold tracking-tight">Selfie match</h3>
                <p className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-400">
                  Upload, paste from clipboard, or snap a live photo to find every picture you appear in.
                </p>
              </div>
            </div>
          </TiltCard>
        </Reveal>

        {/* 2. Group match */}
        <Reveal className="md:col-span-3" delay={0.05}>
          <TiltCard className="h-full rounded-2xl">
            <div className="glass-card glass-card-interactive rounded-2xl p-6 h-full flex flex-col justify-between">
              <div className="flex items-center justify-between mb-5">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-500">
                  <Users className="h-5 w-5" />
                </div>
                <motion.div
                  aria-hidden="true"
                  animate={reducedMotion ? undefined : { x: [0, 4, 0] }}
                  transition={{ duration: 2.8, repeat: Infinity }}
                  className="flex -space-x-1.5"
                >
                  <span className="h-3 w-3 rounded-full bg-emerald-500/70" />
                  <span className="h-3 w-3 rounded-full bg-blue-500/70" />
                  <span className="h-3 w-3 rounded-full bg-indigo-500/70" />
                </motion.div>
              </div>
              <div>
                <h3 className="text-lg font-semibold tracking-tight">Group match</h3>
                <p className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-400">
                  Add 2 to 5 selfies to find group photos where everyone appears together.
                </p>
              </div>
            </div>
          </TiltCard>
        </Reveal>

        {/* 3. Describe it */}
        <Reveal className="md:col-span-2" delay={0.1}>
          <TiltCard className="h-full rounded-2xl">
            <div className="glass-card glass-card-interactive rounded-2xl p-6 h-full flex flex-col justify-between">
              <div className="flex items-center justify-between mb-5">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500/15 text-amber-500">
                  <Sparkles className="h-5 w-5" />
                </div>
                <motion.div
                  aria-hidden="true"
                  animate={reducedMotion ? undefined : { rotate: [0, 12, 0] }}
                  transition={{ duration: 3.2, repeat: Infinity }}
                  className="text-amber-500/70"
                >
                  <Sparkles className="h-4 w-4" />
                </motion.div>
              </div>
              <div>
                <h3 className="text-lg font-semibold tracking-tight">Describe it</h3>
                <p className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-400">
                  Search indexed photos with natural phrases like &ldquo;birthday cake&rdquo; or &ldquo;group photo outdoors&rdquo;.
                </p>
              </div>
            </div>
          </TiltCard>
        </Reveal>

        {/* 4. Export anywhere */}
        <Reveal className="md:col-span-2" delay={0.15}>
          <TiltCard className="h-full rounded-2xl">
            <div className="glass-card glass-card-interactive rounded-2xl p-6 h-full flex flex-col justify-between">
              <div className="flex items-center justify-between mb-5">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-400">
                  <FolderUp className="h-5 w-5" />
                </div>
                <motion.div
                  aria-hidden="true"
                  animate={reducedMotion ? undefined : { y: [0, -3, 0] }}
                  transition={{ duration: 2.4, repeat: Infinity }}
                  className="h-2.5 w-2.5 rounded-full bg-indigo-400"
                />
              </div>
              <div>
                <h3 className="text-lg font-semibold tracking-tight">Export anywhere</h3>
                <p className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-400">
                  Send selected matches straight to Google Drive or OneDrive, or download a ZIP archive.
                </p>
              </div>
            </div>
          </TiltCard>
        </Reveal>

        {/* 5. Private by design */}
        <Reveal className="md:col-span-2" delay={0.2}>
          <TiltCard className="h-full rounded-2xl">
            <div className="glass-card glass-card-interactive rounded-2xl p-6 h-full flex flex-col justify-between">
              <div className="flex items-center justify-between mb-5">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-500/15 text-teal-400">
                  <Lock className="h-5 w-5" />
                </div>
                <motion.div
                  aria-hidden="true"
                  animate={reducedMotion ? undefined : { opacity: [0.5, 1, 0.5] }}
                  transition={{ duration: 3, repeat: Infinity }}
                  className="h-2.5 w-2.5 rounded-full bg-teal-400"
                />
              </div>
              <div>
                <h3 className="text-lg font-semibold tracking-tight">Private by design</h3>
                <p className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-400">
                  Only the folders you pick are scanned, and public folder links work with no sign-in required.
                </p>
              </div>
            </div>
          </TiltCard>
        </Reveal>
      </div>
    </section>
  );
}
