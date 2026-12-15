"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import {
  Activity,
  Camera,
  ChevronDown,
  Cloud,
  FolderOpen,
  Images,
  Layers,
  LayoutDashboard,
  Moon,
  MoreHorizontal,
  Search,
  Settings,
  Share2,
  Sparkles,
  Sun,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { useTheme } from "./ThemeProvider";
import { PageHeader } from "./ui";
import { ease, spring } from "@/lib/motion";

const CORE_TABS = [
  { href: "/search/selfie", label: "Find by Selfie", shortLabel: "Selfie", icon: Camera },
  { href: "/search/ai", label: "AI Search", shortLabel: "AI Search", icon: Sparkles },
  { href: "/results", label: "Gallery", shortLabel: "Gallery", icon: Images },
];

const MORE_GROUPS = [
  {
    label: "Search",
    items: [
      { href: "/search/people", label: "Multi-Person Search", icon: Search },
      { href: "/faces", label: "Face Discovery", icon: Users },
    ],
  },
  {
    label: "Library",
    items: [
      { href: "/albums", label: "Albums & Sources", icon: FolderOpen },
      { href: "/persons", label: "People Manager", icon: UserCheck },
      { href: "/collections", label: "Collections", icon: Layers },
      { href: "/export", label: "Export & Share", icon: Share2 },
    ],
  },
  {
    label: "Account",
    items: [
      { href: "/connections", label: "Cloud Connections", icon: Cloud },
      { href: "/scans", label: "Scan Progress", icon: Activity },
      { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { href: "/settings", label: "Settings", icon: Settings },
    ],
  },
];

export function AppShell({
  title,
  subtitle,
  eyebrow,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  eyebrow?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const { theme, toggleTheme } = useTheme();
  const [moreOpenForPath, setMoreOpenForPath] = useState<string | null>(null);
  const [sheetOpenForPath, setSheetOpenForPath] = useState<string | null>(null);
  const [scrolled, setScrolled] = useState(false);
  const moreContainerRef = useRef<HTMLDivElement | null>(null);
  const moreTriggerRef = useRef<HTMLButtonElement | null>(null);

  const resolvedEyebrow =
    eyebrow ??
    (pathname.startsWith("/search")
      ? "AI Search"
      : ["/connections", "/scans", "/dashboard", "/settings"].includes(pathname)
      ? "Workspace"
      : "Photo Library");

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const moreOpen = moreOpenForPath === pathname;
  const sheetOpen = sheetOpenForPath === pathname;
  const setMoreOpen = (next: boolean | ((prev: boolean) => boolean)) => {
    setMoreOpenForPath((prev) => {
      const prevBool = prev === pathname;
      const target = typeof next === "function" ? next(prevBool) : next;
      return target ? pathname : null;
    });
  };
  const setSheetOpen = (next: boolean) => {
    setSheetOpenForPath(next ? pathname : null);
  };

  const isMoreRoute = MORE_GROUPS.some((g) =>
    g.items.some((item) => pathname === item.href)
  );

  // Close menus on Esc or outside click
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (moreOpen) {
          setMoreOpenForPath(null);
          moreTriggerRef.current?.focus();
        }
        if (sheetOpen) {
          setSheetOpenForPath(null);
        }
      }
    };
    const onPointerDown = (e: MouseEvent) => {
      if (
        moreOpen &&
        moreContainerRef.current &&
        !moreContainerRef.current.contains(e.target as Node)
      ) {
        setMoreOpenForPath(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("mousedown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("mousedown", onPointerDown);
    };
  }, [moreOpen, sheetOpen]);

  return (
    <div className="min-h-screen flex flex-col bg-transparent text-zinc-900 dark:text-zinc-100">
      <header
        className={`sticky top-0 z-30 border-b border-zinc-200/80 dark:border-white/10 bg-white/75 dark:bg-white/5 backdrop-blur-xl pt-safe transition-shadow duration-200 ${
          scrolled ? "shadow-md shadow-black/5 dark:shadow-black/35" : ""
        }`}
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6">
            <Link
              href="/"
              className="flex items-center gap-2.5 shrink-0 rounded-lg py-1 pr-1"
            >
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-blue-600 to-blue-500 text-white font-bold text-xs shadow-sm shadow-blue-600/25">
                AI
              </div>
              <span className="font-semibold text-sm tracking-tight">
                Photo Finder
              </span>
            </Link>

            <nav aria-label="Primary" className="hidden md:flex items-center gap-1 rounded-xl bg-zinc-100/80 dark:bg-white/[0.04] p-1 border border-zinc-200/70 dark:border-white/[0.06]">
              {CORE_TABS.map((tab) => {
                const Icon = tab.icon;
                const active = pathname === tab.href;
                return (
                  <Link
                    key={tab.href}
                    href={tab.href}
                    className={`relative inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors z-10 ${
                      active
                        ? "text-white"
                        : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="navbar-active-pill"
                        transition={spring}
                        className="absolute inset-0 -z-10 rounded-lg bg-blue-600 shadow-sm shadow-blue-600/30"
                      />
                    )}
                    <Icon className="h-4 w-4" />
                    <span>{tab.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2">
            <div ref={moreContainerRef} className="relative hidden md:block">
              <button
                ref={moreTriggerRef}
                type="button"
                aria-expanded={moreOpen}
                aria-haspopup="menu"
                onClick={() => setMoreOpen((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer min-h-[36px] ${
                  moreOpen || isMoreRoute
                    ? "border-blue-500/40 bg-blue-500/10 text-blue-600 dark:text-blue-400"
                    : "border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                }`}
              >
                <span>More</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform duration-200 ${
                    moreOpen ? "rotate-180" : ""
                  }`}
                />
              </button>

              <AnimatePresence>
                {moreOpen && (
                  <motion.div
                    role="menu"
                    aria-label="More tools"
                    initial={{ opacity: 0, scale: 0.95, y: -4 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.95, y: -4 }}
                    transition={{ duration: 0.18, ease }}
                    style={{ transformOrigin: "top right" }}
                    className="absolute right-0 mt-2 w-60 z-50 rounded-2xl border border-zinc-200 dark:border-white/10 bg-white/95 dark:bg-zinc-900/95 backdrop-blur-xl p-2 shadow-xl shadow-black/15 dark:shadow-black/50"
                  >
                    {MORE_GROUPS.map((group, groupIdx) => (
                      <div
                        key={group.label}
                        className={
                          groupIdx > 0
                            ? "mt-1.5 pt-1.5 border-t border-zinc-200/70 dark:border-white/10"
                            : ""
                        }
                      >
                        <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                          {group.label}
                        </div>
                        <div className="space-y-0.5">
                          {group.items.map((item) => {
                            const Icon = item.icon;
                            const active = pathname === item.href;
                            return (
                              <Link
                                key={item.href}
                                href={item.href}
                                role="menuitem"
                                onClick={() => setMoreOpen(false)}
                                className={`flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs font-medium transition-colors ${
                                  active
                                    ? "bg-blue-600/10 text-blue-600 dark:text-blue-400"
                                    : "text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-white/[0.06]"
                                }`}
                              >
                                <Icon className="h-3.5 w-3.5 shrink-0" />
                                <span>{item.label}</span>
                              </Link>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
              className="relative flex h-10 w-10 items-center justify-center rounded-xl text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              <AnimatePresence mode="wait" initial={false}>
                {theme === "dark" ? (
                  <motion.span
                    key="moon"
                    initial={{ opacity: 0, rotate: -45, scale: 0.7 }}
                    animate={{ opacity: 1, rotate: 0, scale: 1 }}
                    exit={{ opacity: 0, rotate: 45, scale: 0.7 }}
                    transition={{ duration: 0.18, ease }}
                    className="inline-flex"
                  >
                    <Moon className="h-4 w-4" />
                  </motion.span>
                ) : (
                  <motion.span
                    key="sun"
                    initial={{ opacity: 0, rotate: 45, scale: 0.7 }}
                    animate={{ opacity: 1, rotate: 0, scale: 1 }}
                    exit={{ opacity: 0, rotate: -45, scale: 0.7 }}
                    transition={{ duration: 0.18, ease }}
                    className="inline-flex"
                  >
                    <Sun className="h-4 w-4" />
                  </motion.span>
                )}
              </AnimatePresence>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 bg-transparent max-w-6xl w-full mx-auto px-4 sm:px-6 pt-10 sm:pt-12 pb-28 md:pb-12">
        <PageHeader
          eyebrow={resolvedEyebrow}
          title={title}
          subtitle={subtitle}
          actions={actions}
        />
        {children}
      </main>

      {/* Mobile fixed bottom navigation bar */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-zinc-200/80 dark:border-white/10 bg-white/85 dark:bg-zinc-950/85 backdrop-blur-xl px-2 pt-1.5 pb-safe"
      >
        <div className="grid grid-cols-4 gap-1 max-w-md mx-auto">
          {CORE_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = pathname === tab.href;
            return (
              <Link
                key={tab.href}
                href={tab.href}
                className={`relative flex flex-col items-center justify-center gap-0.5 rounded-xl min-h-[48px] px-1 py-1 text-[11px] font-medium transition-colors ${
                  active
                    ? "text-blue-600 dark:text-blue-400"
                    : "text-zinc-500 dark:text-zinc-400"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="mobile-tab-indicator"
                    transition={spring}
                    className="absolute inset-1 -z-10 rounded-xl bg-blue-600/10"
                  />
                )}
                <Icon className="h-5 w-5" />
                <span className="truncate max-w-full">{tab.shortLabel}</span>
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setSheetOpen(true)}
            aria-expanded={sheetOpen}
            className={`relative flex flex-col items-center justify-center gap-0.5 rounded-xl min-h-[48px] px-1 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
              sheetOpen || isMoreRoute
                ? "text-blue-600 dark:text-blue-400 bg-blue-600/10"
                : "text-zinc-500 dark:text-zinc-400"
            }`}
          >
            <MoreHorizontal className="h-5 w-5" />
            <span>More</span>
          </button>
        </div>
      </nav>

      {/* Mobile bottom sheet for More tools */}
      <AnimatePresence>
        {sheetOpen && (
          <div className="md:hidden fixed inset-0 z-50 flex items-end">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => setSheetOpen(false)}
              className="absolute inset-0 bg-black/60 backdrop-blur-xs"
            />
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="More tools"
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ duration: 0.28, ease }}
              className="relative w-full max-h-[82vh] overflow-y-auto rounded-t-3xl border-t border-zinc-200 dark:border-white/10 bg-white dark:bg-zinc-900 px-4 pt-3 pb-safe shadow-2xl"
            >
              <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-zinc-300 dark:bg-zinc-700" />
              <div className="flex items-center justify-between mb-3 px-1">
                <span className="text-sm font-semibold">All Tools</span>
                <button
                  type="button"
                  onClick={() => setSheetOpen(false)}
                  aria-label="Close menu"
                  className="flex h-10 w-10 items-center justify-center rounded-xl text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="space-y-4 pb-2">
                {MORE_GROUPS.map((group) => (
                  <div key={group.label}>
                    <div className="px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                      {group.label}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {group.items.map((item) => {
                        const Icon = item.icon;
                        const active = pathname === item.href;
                        return (
                          <Link
                            key={item.href}
                            href={item.href}
                            onClick={() => setSheetOpen(false)}
                            className={`flex items-center gap-2.5 rounded-xl border px-3 min-h-[46px] text-xs font-medium transition-colors ${
                              active
                                ? "border-blue-500/40 bg-blue-600/10 text-blue-600 dark:text-blue-400"
                                : "border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                            }`}
                          >
                            <Icon className="h-4 w-4 shrink-0" />
                            <span className="truncate">{item.label}</span>
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
