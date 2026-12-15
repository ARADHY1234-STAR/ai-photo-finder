"use client";

import React, { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ChevronDown } from "lucide-react";
import { Reveal } from "@/components/Reveal";
import { ease } from "@/lib/motion";

const FAQS = [
  {
    q: "Is an account required?",
    a: "No. You can paste any public Google Drive or OneDrive folder link and search right away without signing in. Sign in with Google only if you want to browse private Drive folders or export matches back to Drive.",
  },
  {
    q: "How many selfies can I upload?",
    a: "You can upload, paste, or capture 1 to 5 selfies at once. Use 1 selfie to find every photo of one person, or add multiple selfies to find group photos where everyone appears together.",
  },
  {
    q: "Which folders are supported?",
    a: "You can scan Google Drive folders (via sign-in or a public link), OneDrive folders, or local folders when running the local scanner.",
  },
  {
    q: "What happens to my photos?",
    a: "Your original photos stay in your Google Drive, OneDrive, or local folder. The app indexes faces and visual embeddings for the folders you choose to scan so you can search and export matches.",
  },
  {
    q: "Can I search by description instead of a selfie?",
    a: "Yes. On the AI Search page, prepare your indexed photos for search and then type everyday phrases like “birthday cake” or “group photo outdoors”.",
  },
];

export function FaqSection() {
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  const reducedMotion = useReducedMotion();

  return (
    <section id="faq" className="scroll-mt-24 py-16 sm:py-24">
      <Reveal>
        <div className="text-center max-w-2xl mx-auto mb-10">
          <span className="inline-flex items-center rounded-full border border-blue-500/25 bg-blue-500/10 px-3 py-1 text-xs font-medium text-blue-600 dark:text-blue-400 mb-3">
            FAQ
          </span>
          <h2 className="text-2xl sm:text-4xl font-semibold tracking-tight">
            Common questions
          </h2>
        </div>
      </Reveal>

      <div className="max-w-3xl mx-auto space-y-3">
        {FAQS.map((item, idx) => {
          const isOpen = openIdx === idx;
          return (
            <Reveal key={item.q} delay={idx * 0.04}>
              <div className="glass-card rounded-2xl overflow-hidden">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenIdx(isOpen ? null : idx)}
                  className="w-full flex items-center justify-between gap-4 px-5 py-4 text-left font-medium text-sm sm:text-base cursor-pointer"
                >
                  <span>{item.q}</span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-zinc-500 transition-transform duration-200 ${
                      isOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      initial={reducedMotion ? { opacity: 1 } : { height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={reducedMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
                      transition={{ duration: 0.22, ease }}
                      className="overflow-hidden"
                    >
                      <p className="px-5 pb-4 text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                        {item.a}
                      </p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </Reveal>
          );
        })}
      </div>
    </section>
  );
}
