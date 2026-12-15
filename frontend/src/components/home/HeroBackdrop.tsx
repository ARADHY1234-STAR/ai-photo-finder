"use client";

import React, { Component, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useReducedMotion } from "motion/react";
import { Sparkles } from "lucide-react";
import { Illustration } from "@/components/ui";
import { useTheme } from "@/components/ThemeProvider";

const HeroScene = dynamic(() => import("@/components/three/HeroScene"), {
  ssr: false,
});

interface ErrorBoundaryState {
  hasError: boolean;
}

class CanvasErrorBoundary extends Component<
  { children: React.ReactNode; onError: () => void },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch() {
    this.props.onError();
  }

  render() {
    if (this.state.hasError) return null;
    return this.props.children;
  }
}

export function HeroBackdrop({ inView }: { inView: boolean }) {
  const reducedMotion = useReducedMotion();
  const { theme } = useTheme();
  const [webglSupported, setWebglSupported] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [tabHidden, setTabHidden] = useState(false);
  const [canvasReady, setCanvasReady] = useState(false);
  const [canvasFailed, setCanvasFailed] = useState(false);

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768);
    check();
    window.addEventListener("resize", check, { passive: true });
    return () => window.removeEventListener("resize", check);
  }, []);

  useEffect(() => {
    const onVisibility = () => setTabHidden(document.hidden);
    onVisibility();
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  useEffect(() => {
    try {
      const canvas = document.createElement("canvas");
      const gl =
        canvas.getContext("webgl2") ||
        canvas.getContext("webgl") ||
        canvas.getContext("experimental-webgl");
      setWebglSupported(Boolean(gl));
    } catch {
      setWebglSupported(false);
    }
  }, []);

  const showCanvas = Boolean(webglSupported && !reducedMotion && !canvasFailed);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      {/* Static priority fallback image shown first, crossfades out when 3D canvas is ready */}
      <div
        className={`absolute inset-0 flex items-center justify-end pr-4 sm:pr-12 transition-opacity duration-700 ${
          showCanvas && canvasReady ? "opacity-0" : "opacity-55 dark:opacity-45"
        }`}
      >
        <div className="w-full max-w-2xl aspect-video">
          <Illustration
            src="/assets/home/hero-match.webp"
            alt=""
            width={1024}
            height={576}
            priority
            className="h-full w-full"
            imgClassName="object-contain"
            fallbackIcon={<Sparkles className="h-12 w-12 text-blue-400" />}
          />
        </div>
      </div>

      {/* 3D Canvas */}
      {showCanvas && (
        <CanvasErrorBoundary onError={() => setCanvasFailed(true)}>
          <div
            className={`absolute inset-0 transition-opacity duration-700 ${
              canvasReady ? "opacity-100" : "opacity-0"
            }`}
          >
            <HeroScene
              paused={!inView || tabHidden}
              isMobile={isMobile}
              isDark={theme === "dark"}
              onReady={() => setCanvasReady(true)}
            />
          </div>
        </CanvasErrorBoundary>
      )}

      {/* Legibility gradient vignette */}
      <div className="absolute inset-0 bg-gradient-to-r from-[#fafafa]/95 via-[#fafafa]/70 to-transparent dark:from-[#07080c]/95 dark:via-[#07080c]/70 dark:to-transparent" />
      <div className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-[#fafafa] to-transparent dark:from-[#07080c] dark:to-transparent" />
    </div>
  );
}
