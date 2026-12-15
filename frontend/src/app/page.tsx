"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ReactLenis } from "lenis/react";
import {
  ArrowRight,
  ChevronDown,
  ClipboardPaste,
  Cloud,
  Link2,
  Moon,
  Sparkles,
  Sun,
} from "lucide-react";
import { useTheme } from "@/components/ThemeProvider";
import { Button, ErrorBanner } from "@/components/ui";
import { HeroBackdrop } from "@/components/home/HeroBackdrop";
import { HowItWorksSection } from "@/components/home/HowItWorksSection";
import { InteractivePreviewSection } from "@/components/home/InteractivePreviewSection";
import { BentoFeaturesSection } from "@/components/home/BentoFeaturesSection";
import { FaqSection } from "@/components/home/FaqSection";
import { StartOptionsSection } from "@/components/home/StartOptionsSection";
import { api } from "@/lib/api";
import { ease, fadeUp, stagger } from "@/lib/motion";

function validateDriveInput(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const isCloudUrl =
    /^https?:\/\/(drive\.google\.com|docs\.google\.com|1drv\.ms|onedrive\.live\.com|[\w.-]+\.sharepoint\.com)/i.test(
      trimmed
    );
  const isFolderId = /^[a-zA-Z0-9_-]{10,}$/.test(trimmed);
  if (!isCloudUrl && !isFolderId) {
    return "Enter a valid Google Drive or OneDrive folder link (or folder ID).";
  }
  return null;
}

export default function HomePage() {
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const reducedMotion = useReducedMotion();
  const [publicExpanded, setPublicExpanded] = useState(false);
  const [publicLink, setPublicLink] = useState("");
  const [linkError, setLinkError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scrolled, setScrolled] = useState(false);
  const [heroInView, setHeroInView] = useState(true);
  const heroRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const el = heroRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        setHeroInView(entries[0]?.isIntersecting ?? true);
      },
      { threshold: 0.05 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const handleDirectGoogleLogin = async () => {
    setError(null);
    setLoggingIn(true);
    try {
      const { auth_url } = await api.googleLoginUrl();
      window.location.href = auth_url;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start Google sign-in");
      setLoggingIn(false);
    }
  };

  const handlePublicLinkChange = (value: string) => {
    setPublicLink(value);
    if (linkError) {
      setLinkError(validateDriveInput(value));
    }
  };

  const handlePasteLink = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        const cleaned = text.trim();
        setPublicLink(cleaned);
        setLinkError(validateDriveInput(cleaned));
      }
    } catch {
      setLinkError("Clipboard permission denied — paste directly into the box.");
    }
  };

  const handlePublicContinue = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = publicLink.trim();
    if (!trimmed) {
      router.push("/search/selfie?public=1");
      return;
    }
    const validationErr = validateDriveInput(trimmed);
    if (validationErr) {
      setLinkError(validationErr);
      return;
    }
    router.push(`/search/selfie?public=1&drive=${encodeURIComponent(trimmed)}`);
  };

  const liveValidationMsg = publicLink.trim() ? validateDriveInput(publicLink) : null;

  const content = (
    <div className="relative min-h-screen bg-transparent text-zinc-900 dark:text-zinc-100 flex flex-col">
      {/* Sticky Navbar: transparent at top -> glass blur on scroll */}
      <header
        className={`fixed top-0 inset-x-0 z-40 pt-safe transition-all duration-200 ${
          scrolled
            ? "border-b border-zinc-200/80 dark:border-white/10 bg-white/80 dark:bg-zinc-950/75 backdrop-blur-xl shadow-md shadow-black/5 dark:shadow-black/35"
            : "bg-transparent"
        }`}
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2.5 shrink-0">
            <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center font-bold text-sm text-white shadow-sm shadow-blue-600/30">
              AI
            </div>
            <span className="font-semibold tracking-tight text-sm sm:text-base">
              AI Photo Finder
            </span>
          </Link>

          <nav
            aria-label="Landing navigation"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-zinc-600 dark:text-zinc-300"
          >
            <a
              href="#how-it-works"
              className="hover:text-zinc-950 dark:hover:text-white transition-colors"
            >
              How it works
            </a>
            <a
              href="#features"
              className="hover:text-zinc-950 dark:hover:text-white transition-colors"
            >
              Features
            </a>
            <a
              href="#faq"
              className="hover:text-zinc-950 dark:hover:text-white transition-colors"
            >
              FAQ
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
              className="flex h-10 w-10 items-center justify-center rounded-xl text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/60 dark:hover:bg-white/10 transition-colors cursor-pointer"
            >
              {theme === "dark" ? (
                <Moon className="h-4 w-4" />
              ) : (
                <Sun className="h-4 w-4" />
              )}
            </button>
            <Link
              href="/search/selfie"
              className="inline-flex items-center gap-1.5 rounded-xl glass-card px-3.5 min-h-[40px] text-xs font-medium text-zinc-800 dark:text-zinc-100 hover:bg-white/90 dark:hover:bg-white/10 transition-colors"
            >
              Open Workspace <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      {/* HERO (min-h-[100dvh]) with 3D scene background */}
      <section
        ref={heroRef}
        className="relative min-h-[100dvh] flex flex-col justify-center overflow-hidden pt-20 pb-14"
      >
        <HeroBackdrop inView={heroInView} />

        <div className="relative z-10 max-w-6xl w-full mx-auto px-4 sm:px-6 my-auto">
          <motion.div
            variants={stagger}
            initial="hidden"
            animate="visible"
            className="max-w-2xl"
          >
            <motion.div variants={fadeUp}>
              <div className="inline-flex items-center gap-2 rounded-full border border-blue-500/25 bg-blue-500/10 px-3 py-1 text-xs font-medium text-blue-600 dark:text-blue-400 mb-4">
                <Sparkles className="h-3.5 w-3.5" />
                <span>Selfie &amp; Group Photo Discovery</span>
              </div>
            </motion.div>

            <motion.h1
              variants={fadeUp}
              className="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight leading-[1.06]"
            >
              Find every photo you&apos;re in,{" "}
              <span className="font-serif-accent italic font-normal bg-gradient-to-r from-blue-500 to-emerald-400 bg-clip-text text-transparent">
                in seconds
              </span>
              .
            </motion.h1>

            <motion.p
              variants={fadeUp}
              className="mt-4 text-sm sm:text-base text-zinc-600 dark:text-zinc-300 max-w-xl leading-relaxed"
            >
              Sign in with Google Drive or paste any public folder link to match faces and group shots instantly.
            </motion.p>

            {error && (
              <motion.div variants={fadeUp} className="mt-4">
                <ErrorBanner message={error} onDismiss={() => setError(null)} />
              </motion.div>
            )}

            {/* CTAs directly under subhead */}
            <motion.div variants={fadeUp} className="mt-6 space-y-3">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <Button
                  variant="primary"
                  size="lg"
                  loading={loggingIn}
                  onClick={handleDirectGoogleLogin}
                  icon={<Cloud className="h-4 w-4" />}
                  className="sm:w-auto"
                >
                  Continue with Google
                  <ArrowRight className="h-4 w-4" />
                </Button>

                {!publicExpanded && (
                  <Button
                    variant="secondary"
                    size="lg"
                    onClick={() => setPublicExpanded(true)}
                    icon={<Link2 className="h-4 w-4 text-emerald-500" />}
                    className="sm:w-auto"
                  >
                    Try without account
                  </Button>
                )}
              </div>

              <AnimatePresence initial={false}>
                {publicExpanded && (
                  <motion.form
                    key="hero-public-form"
                    initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                    transition={{ duration: 0.2, ease }}
                    onSubmit={handlePublicContinue}
                    className="glass-card rounded-2xl p-3 sm:p-4 space-y-2.5 max-w-xl"
                  >
                    <div className="relative flex items-center">
                      <input
                        type="text"
                        autoFocus
                        value={publicLink}
                        onChange={(e) => handlePublicLinkChange(e.target.value)}
                        placeholder="Paste public Google Drive folder link..."
                        aria-label="Public Google Drive folder link"
                        aria-invalid={Boolean(linkError || liveValidationMsg)}
                        className={`w-full min-h-[44px] rounded-xl border bg-white/90 dark:bg-zinc-950/90 pl-3.5 pr-20 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none ${
                          linkError || liveValidationMsg
                            ? "border-rose-500/70 focus:border-rose-500"
                            : "border-zinc-300 dark:border-zinc-700 focus:border-emerald-500"
                        }`}
                      />
                      <button
                        type="button"
                        onClick={handlePasteLink}
                        className="absolute right-1.5 inline-flex items-center gap-1 rounded-lg px-2.5 min-h-[34px] text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                      >
                        <ClipboardPaste className="h-3.5 w-3.5" />
                        <span>Paste</span>
                      </button>
                    </div>

                    {(linkError || liveValidationMsg) && (
                      <p role="alert" className="text-xs text-rose-500">
                        {linkError || liveValidationMsg}
                      </p>
                    )}

                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setPublicExpanded(false);
                          setLinkError(null);
                        }}
                      >
                        Cancel
                      </Button>
                      <Button
                        type="submit"
                        variant="emerald"
                        size="md"
                        disabled={Boolean(liveValidationMsg)}
                        className="flex-1"
                      >
                        {publicLink.trim() ? "Continue with Public Link" : "Open Public Workspace"}
                        <ArrowRight className="h-4 w-4" />
                      </Button>
                    </div>
                  </motion.form>
                )}
              </AnimatePresence>

              {/* Chips under CTAs */}
              <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-zinc-600 dark:text-zinc-400">
                <span className="glass-card rounded-full px-3 py-1">Google Drive</span>
                <span className="glass-card rounded-full px-3 py-1">OneDrive</span>
                <span className="glass-card rounded-full px-3 py-1">Works on your phone</span>
              </div>
            </motion.div>
          </motion.div>
        </div>

        {/* Scroll hint */}
        <a
          href="#how-it-works"
          aria-label="Scroll to How it works"
          className="relative z-10 mt-6 mx-auto inline-flex flex-col items-center gap-1 text-xs text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 transition-colors"
        >
          <span>Scroll to explore</span>
          <motion.span
            animate={reducedMotion ? undefined : { y: [0, 5, 0] }}
            transition={{ duration: 1.8, repeat: Infinity }}
          >
            <ChevronDown className="h-4 w-4" />
          </motion.span>
        </a>
      </section>

      {/* Sections below the hero */}
      <main className="max-w-6xl w-full mx-auto px-4 sm:px-6">
        <HowItWorksSection />
        <InteractivePreviewSection />
        <BentoFeaturesSection />
        <FaqSection />
        <StartOptionsSection
          loggingIn={loggingIn}
          onGoogleLogin={handleDirectGoogleLogin}
          onTryInstantly={() => {
            setPublicExpanded(true);
            heroRef.current?.scrollIntoView({
              behavior: reducedMotion ? "auto" : "smooth",
            });
          }}
        />
      </main>

      {/* Footer */}
      <footer className="border-t border-zinc-200/80 dark:border-white/10 mt-12">
        <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 pb-safe flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-zinc-500 dark:text-zinc-400">
          <div className="flex flex-wrap items-center justify-center gap-5">
            <a href="#how-it-works" className="hover:text-zinc-900 dark:hover:text-zinc-200 transition-colors">
              How it works
            </a>
            <a href="#features" className="hover:text-zinc-900 dark:hover:text-zinc-200 transition-colors">
              Features
            </a>
            <a href="#faq" className="hover:text-zinc-900 dark:hover:text-zinc-200 transition-colors">
              FAQ
            </a>
            <Link href="/search/selfie" className="hover:text-zinc-900 dark:hover:text-zinc-200 transition-colors">
              Find by Selfie
            </Link>
            <Link href="/search/ai" className="hover:text-zinc-900 dark:hover:text-zinc-200 transition-colors">
              AI Search
            </Link>
          </div>
          <Link
            href="/dashboard"
            className="font-medium text-zinc-700 dark:text-zinc-300 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
          >
            Open Full Dashboard &amp; Advanced Tools
          </Link>
        </div>
      </footer>
    </div>
  );

  if (reducedMotion) {
    return content;
  }

  return <ReactLenis root>{content}</ReactLenis>;
}
