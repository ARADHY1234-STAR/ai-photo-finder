"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowRight,
  ClipboardPaste,
  Cloud,
  Link2,
  Moon,
  Sparkles,
  Sun,
} from "lucide-react";
import { useTheme } from "@/components/ThemeProvider";
import { Button, ErrorBanner, Illustration } from "@/components/ui";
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
  const [publicExpanded, setPublicExpanded] = useState(false);
  const [publicLink, setPublicLink] = useState("");
  const [linkError, setLinkError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

  const handleSpotlightMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--spotlight-x", `${e.clientX - rect.left}px`);
    e.currentTarget.style.setProperty("--spotlight-y", `${e.clientY - rect.top}px`);
  };

  const liveValidationMsg = publicLink.trim() ? validateDriveInput(publicLink) : null;

  return (
    <div className="relative min-h-screen overflow-hidden bg-transparent text-zinc-900 dark:text-zinc-100 flex flex-col justify-between">
      {/* Optional subtle hero texture */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <div className="hidden dark:block absolute inset-0 opacity-35">
          <Illustration
            src="/assets/home/hero-bg-dark.webp"
            alt=""
            fill
            priority
            sizes="100vw"
            className="h-full w-full"
            imgClassName="object-cover mix-blend-screen"
          />
        </div>
        <div className="dark:hidden absolute inset-0 opacity-20">
          <Illustration
            src="/assets/home/hero-bg-light.webp"
            alt=""
            fill
            priority
            sizes="100vw"
            className="h-full w-full"
            imgClassName="object-cover"
          />
        </div>
      </div>

      {/* Header */}
      <header className="relative z-10 max-w-6xl w-full mx-auto px-4 sm:px-6 pt-safe">
        <div className="flex items-center justify-between py-4">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-blue-600 to-blue-500 flex items-center justify-center font-bold text-sm text-white shadow-sm shadow-blue-600/30">
              AI
            </div>
            <span className="font-semibold tracking-tight text-sm sm:text-base">
              AI Photo Finder
            </span>
          </Link>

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
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200/80 dark:border-white/15 bg-white/70 dark:bg-white/5 backdrop-blur-md px-3.5 min-h-[40px] text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-white dark:hover:bg-white/10 transition-colors"
            >
              Open Workspace <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12 my-auto">
        <motion.div
          variants={stagger}
          initial="hidden"
          animate="visible"
          className="space-y-12"
        >
          {/* Two-column Hero */}
          <div className="grid gap-8 lg:grid-cols-12 items-center">
            <motion.div variants={fadeUp} className="lg:col-span-7 text-center lg:text-left">
              <div className="inline-flex items-center gap-2 rounded-full border border-blue-500/25 bg-blue-500/10 px-3 py-1 text-xs font-medium text-blue-600 dark:text-blue-400 mb-4">
                <Sparkles className="h-3.5 w-3.5" />
                <span>Selfie &amp; Group Photo Discovery</span>
              </div>

              <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight leading-[1.08] bg-gradient-to-br from-zinc-950 via-zinc-800 to-zinc-600 dark:from-white dark:via-zinc-100 dark:to-zinc-400 bg-clip-text text-transparent">
                Find every photo you&apos;re in, in seconds.
              </h1>

              <p className="mt-4 text-sm sm:text-base text-zinc-600 dark:text-zinc-400 max-w-xl mx-auto lg:mx-0">
                Sign in with Google Drive or paste any public folder link to match faces and group shots instantly.
              </p>
            </motion.div>

            <motion.div variants={fadeUp} className="lg:col-span-5">
              <div className="relative mx-auto max-w-md lg:max-w-none animate-float">
                <div className="absolute -inset-6 rounded-3xl bg-gradient-to-tr from-blue-600/40 via-transparent to-emerald-500/40 blur-3xl opacity-40" />
                <Illustration
                  src="/assets/home/hero-match.webp"
                  alt="AI selfie matching preview"
                  width={1024}
                  height={576}
                  priority
                  className="relative aspect-video w-full rounded-3xl overflow-hidden bg-gradient-to-br from-zinc-900 to-zinc-950 ring-1 ring-white/10 shadow-[0_0_120px_-30px_rgb(37_99_235/0.55)] dark:bg-none dark:ring-0 dark:shadow-none"
                  imgClassName="object-cover dark:mix-blend-screen"
                  fallbackIcon={<Sparkles className="h-10 w-10 text-blue-400" />}
                />
              </div>
            </motion.div>
          </div>

          {error && (
            <motion.div variants={fadeUp}>
              <ErrorBanner message={error} onDismiss={() => setError(null)} />
            </motion.div>
          )}

          {/* Two Start Cards */}
          <motion.div variants={fadeUp} className="grid gap-6 md:grid-cols-2">
            {/* Primary Card: Direct Google Login */}
            <div
              onMouseMove={handleSpotlightMove}
              style={
                {
                  "--spotlight-x": "50%",
                  "--spotlight-y": "50%",
                } as React.CSSProperties
              }
              className="group relative rounded-3xl glass p-6 sm:p-7 flex flex-col justify-between overflow-hidden transition-[transform,border-color] duration-200 hover:-translate-y-0.5 hover:border-blue-500/40"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300"
                style={{
                  background:
                    "radial-gradient(360px circle at var(--spotlight-x) var(--spotlight-y), rgba(37, 99, 235, 0.14), transparent 70%)",
                }}
              />

              <div className="relative z-10">
                <Illustration
                  src="/assets/home/card-account.webp"
                  alt="Google account access"
                  width={160}
                  height={96}
                  className="h-20 w-28 rounded-2xl overflow-hidden bg-gradient-to-br from-zinc-900 to-zinc-950 ring-1 ring-white/10 shadow-sm dark:bg-none dark:ring-0 dark:shadow-none mb-5"
                  imgClassName="object-cover dark:mix-blend-screen"
                  fallbackIcon={<Cloud className="h-7 w-7 text-blue-400" />}
                />
                <h2 className="text-lg font-semibold tracking-tight">
                  1. Direct Google Login
                </h2>
                <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
                  Sign in with your Google account to scan private Drive folders and export matched photos directly back to Drive.
                </p>
              </div>

              <div className="relative z-10 mt-6">
                <Button
                  variant="primary"
                  size="lg"
                  loading={loggingIn}
                  onClick={handleDirectGoogleLogin}
                  icon={<Cloud className="h-4 w-4" />}
                  className="w-full"
                >
                  Continue with Google
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            </div>

            {/* Secondary Card: Use Without Account (expands in place) */}
            <div
              onMouseMove={handleSpotlightMove}
              style={
                {
                  "--spotlight-x": "50%",
                  "--spotlight-y": "50%",
                } as React.CSSProperties
              }
              className="group relative rounded-3xl glass p-6 sm:p-7 flex flex-col justify-between overflow-hidden transition-[transform,border-color] duration-200 hover:-translate-y-0.5 hover:border-emerald-500/40"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300"
                style={{
                  background:
                    "radial-gradient(360px circle at var(--spotlight-x) var(--spotlight-y), rgba(16, 185, 129, 0.14), transparent 70%)",
                }}
              />

              <div className="relative z-10">
                <Illustration
                  src="/assets/home/card-public.webp"
                  alt="Public Drive link access"
                  width={160}
                  height={96}
                  className="h-20 w-28 rounded-2xl overflow-hidden bg-gradient-to-br from-zinc-900 to-zinc-950 ring-1 ring-white/10 shadow-sm dark:bg-none dark:ring-0 dark:shadow-none mb-5"
                  imgClassName="object-cover dark:mix-blend-screen"
                  fallbackIcon={<Link2 className="h-7 w-7 text-emerald-400" />}
                />
                <h2 className="text-lg font-semibold tracking-tight">
                  2. Use Without Account
                </h2>
                <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
                  No login needed. Paste any public Google Drive folder link and search with a selfie or camera snapshot.
                </p>
              </div>

              <div className="relative z-10 mt-6">
                <AnimatePresence mode="wait" initial={false}>
                  {!publicExpanded ? (
                    <motion.div
                      key="collapsed"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.18, ease }}
                    >
                      <Button
                        variant="emerald"
                        size="lg"
                        onClick={() => setPublicExpanded(true)}
                        icon={<Link2 className="h-4 w-4" />}
                        className="w-full"
                      >
                        Use Without Account
                        <ArrowRight className="h-4 w-4" />
                      </Button>
                    </motion.div>
                  ) : (
                    <motion.form
                      key="expanded"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      transition={{ duration: 0.22, ease }}
                      onSubmit={handlePublicContinue}
                      className="space-y-3"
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
                          size="md"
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
                          size="lg"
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
              </div>
            </div>
          </motion.div>
        </motion.div>
      </main>

      {/* Footer */}
      <footer className="relative z-10 max-w-6xl w-full mx-auto px-4 sm:px-6 py-4 pb-safe text-center text-xs text-zinc-500 dark:text-zinc-500">
        <Link
          href="/dashboard"
          className="hover:text-zinc-800 dark:hover:text-zinc-300 transition-colors"
        >
          Open Full Dashboard &amp; Advanced Tools
        </Link>
      </footer>
    </div>
  );
}
