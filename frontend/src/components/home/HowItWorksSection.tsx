"use client";

import React from "react";
import { motion, useReducedMotion } from "motion/react";
import { Camera, FolderOpen, Images } from "lucide-react";
import { Illustration } from "@/components/ui";
import { TiltCard } from "@/components/TiltCard";
import { Reveal } from "@/components/Reveal";
import { ease, viewportOnce } from "@/lib/motion";

const STEPS = [
  {
    num: "01",
    title: "Add a folder",
    description:
      "Paste a Google Drive or OneDrive folder link and we index every face.",
    image: "/assets/steps/step-folder.webp",
    fallback: <FolderOpen className="h-8 w-8 text-blue-400" />,
  },
  {
    num: "02",
    title: "Drop your selfies",
    description:
      "Upload, paste or snap 1–5 selfies. Add friends to find group shots.",
    image: "/assets/steps/step-selfie.webp",
    fallback: <Camera className="h-8 w-8 text-emerald-400" />,
  },
  {
    num: "03",
    title: "Browse & export",
    description:
      "Browse best matches, then export to Drive, OneDrive or ZIP.",
    image: "/assets/steps/step-results.webp",
    fallback: <Images className="h-8 w-8 text-indigo-400" />,
  },
];

export function HowItWorksSection() {
  const reducedMotion = useReducedMotion();

  return (
    <section id="how-it-works" className="scroll-mt-24 py-16 sm:py-24">
      <Reveal>
        <div className="text-center max-w-2xl mx-auto mb-12">
          <span className="inline-flex items-center rounded-full border border-blue-500/25 bg-blue-500/10 px-3 py-1 text-xs font-medium text-blue-600 dark:text-blue-400 mb-3">
            How it works
          </span>
          <h2 className="text-2xl sm:text-4xl font-semibold tracking-tight">
            Three steps from folder to gallery
          </h2>
        </div>
      </Reveal>

      <div className="relative">
        {/* Connecting line that draws on scroll */}
        <div
          aria-hidden="true"
          className="hidden md:block absolute top-16 left-[16%] right-[16%] h-px bg-zinc-200 dark:bg-white/10 overflow-hidden"
        >
          <motion.div
            initial={{ scaleX: reducedMotion ? 1 : 0 }}
            whileInView={{ scaleX: 1 }}
            viewport={viewportOnce}
            transition={{ duration: 0.9, ease }}
            style={{ transformOrigin: "left" }}
            className="h-full w-full bg-gradient-to-r from-blue-500 via-indigo-500 to-emerald-500"
          />
        </div>

        <div className="grid gap-6 md:grid-cols-3">
          {STEPS.map((step, idx) => (
            <Reveal key={step.num} delay={idx * 0.08}>
              <TiltCard className="h-full rounded-2xl">
                <div className="glass-card glass-card-interactive rounded-2xl p-6 sm:p-7 h-full flex flex-col">
                  <div className="flex items-center justify-between mb-5">
                    <Illustration
                      src={step.image}
                      alt={step.title}
                      width={88}
                      height={88}
                      className="h-20 w-20"
                      imgClassName="object-contain"
                      fallbackIcon={step.fallback}
                    />
                    <span className="text-xs font-semibold tabular-nums text-zinc-400 dark:text-zinc-500">
                      {step.num}
                    </span>
                  </div>
                  <h3 className="text-lg font-semibold tracking-tight mb-2">
                    {step.title}
                  </h3>
                  <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                    {step.description}
                  </p>
                </div>
              </TiltCard>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
