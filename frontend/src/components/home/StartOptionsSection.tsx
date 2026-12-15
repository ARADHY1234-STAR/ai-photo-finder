"use client";

import React from "react";
import { ArrowRight, Cloud, Link2 } from "lucide-react";
import { Button, Illustration } from "@/components/ui";
import { TiltCard } from "@/components/TiltCard";
import { Reveal } from "@/components/Reveal";

export function StartOptionsSection({
  loggingIn,
  onGoogleLogin,
  onTryInstantly,
}: {
  loggingIn: boolean;
  onGoogleLogin: () => void;
  onTryInstantly: () => void;
}) {
  return (
    <section className="py-12 sm:py-20">
      <Reveal>
        <div className="text-center max-w-2xl mx-auto mb-10">
          <h2 className="text-2xl sm:text-4xl font-semibold tracking-tight">
            Choose how to start
          </h2>
          <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
            Pick whichever fits your folder — both take you straight to face matching.
          </p>
        </div>
      </Reveal>

      <div className="grid gap-6 md:grid-cols-2">
        <Reveal delay={0}>
          <TiltCard className="h-full rounded-3xl">
            <div className="glass-card glass-card-interactive rounded-3xl p-6 sm:p-7 h-full flex flex-col justify-between">
              <div>
                <Illustration
                  src="/assets/home/card-account.webp"
                  alt="Google account access"
                  width={112}
                  height={112}
                  className="h-28 w-28 mb-4"
                  imgClassName="object-contain"
                  fallbackIcon={<Cloud className="h-8 w-8 text-blue-400" />}
                />
                <h3 className="text-lg font-semibold tracking-tight">
                  Sign in with Google
                </h3>
                <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
                  Browse private Drive folders and export matched photos directly back to Google Drive.
                </p>
              </div>
              <div className="mt-6">
                <Button
                  variant="primary"
                  size="lg"
                  loading={loggingIn}
                  onClick={onGoogleLogin}
                  icon={<Cloud className="h-4 w-4" />}
                  className="w-full"
                >
                  Sign in with Google
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </TiltCard>
        </Reveal>

        <Reveal delay={0.08}>
          <TiltCard className="h-full rounded-3xl">
            <div className="glass-card glass-card-interactive rounded-3xl p-6 sm:p-7 h-full flex flex-col justify-between">
              <div>
                <Illustration
                  src="/assets/home/card-public.webp"
                  alt="Public Drive link access"
                  width={112}
                  height={112}
                  className="h-28 w-28 mb-4"
                  imgClassName="object-contain"
                  fallbackIcon={<Link2 className="h-8 w-8 text-emerald-400" />}
                />
                <h3 className="text-lg font-semibold tracking-tight">
                  Try instantly
                </h3>
                <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
                  No account needed. Paste a public Google Drive or OneDrive link and start matching right away.
                </p>
              </div>
              <div className="mt-6">
                <Button
                  variant="emerald"
                  size="lg"
                  onClick={onTryInstantly}
                  icon={<Link2 className="h-4 w-4" />}
                  className="w-full"
                >
                  Try without account
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </TiltCard>
        </Reveal>
      </div>
    </section>
  );
}
