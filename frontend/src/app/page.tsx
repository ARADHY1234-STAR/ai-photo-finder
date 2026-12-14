"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Cloud, Link2, Loader2 } from "lucide-react";
import { api } from "@/lib/api";

export default function HomePage() {
  const router = useRouter();
  const [publicLink, setPublicLink] = useState("");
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

  const handlePublicContinue = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = publicLink.trim();
    if (!trimmed) {
      router.push("/search/selfie?public=1");
      return;
    }
    router.push(`/search/selfie?public=1&drive=${encodeURIComponent(trimmed)}`);
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col justify-between p-6">
      <header className="max-w-4xl w-full mx-auto flex items-center justify-between py-2">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-lg bg-blue-600 flex items-center justify-center font-bold text-sm">
            AI
          </div>
          <span className="font-semibold tracking-tight">AI Photo Finder</span>
        </div>
        <Link
          href="/search/selfie"
          className="text-xs text-zinc-400 hover:text-zinc-200 transition-colors"
        >
          Open Workspace →
        </Link>
      </header>

      <main className="max-w-4xl w-full mx-auto my-auto py-10">
        <div className="text-center mb-10">
          <h1 className="text-3xl sm:text-5xl font-bold tracking-tight">
            Find your photos in seconds
          </h1>
          <p className="mt-3 text-zinc-400 text-sm sm:text-base max-w-xl mx-auto">
            Choose how you want to start — sign in with Google Drive, or use a public Drive folder
            link without an account.
          </p>
        </div>

        {error && (
          <div className="mb-6 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-400 text-center">
            {error}
          </div>
        )}

        <div className="grid gap-6 md:grid-cols-2">
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6 flex flex-col justify-between">
            <div>
              <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600/15 text-blue-400 mb-4">
                <Cloud className="h-5 w-5" />
              </div>
              <h2 className="text-lg font-semibold">1. Direct Google Login</h2>
              <p className="mt-2 text-sm text-zinc-400">
                Sign in with your Google account to scan private Drive folders and export matched
                photos directly back to Drive.
              </p>
            </div>
            <button
              onClick={handleDirectGoogleLogin}
              disabled={loggingIn}
              className="mt-6 w-full inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-50 transition-colors"
            >
              {loggingIn ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Cloud className="h-4 w-4" />
              )}
              Continue with Google
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6 flex flex-col justify-between">
            <div>
              <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600/15 text-emerald-400 mb-4">
                <Link2 className="h-5 w-5" />
              </div>
              <h2 className="text-lg font-semibold">2. Use Without Account</h2>
              <p className="mt-2 text-sm text-zinc-400">
                No login needed. Paste any public Google Drive folder link and search with a selfie
                or camera snapshot.
              </p>
            </div>
            <form onSubmit={handlePublicContinue} className="mt-6 space-y-3">
              <input
                type="text"
                value={publicLink}
                onChange={(e) => setPublicLink(e.target.value)}
                placeholder="Paste public Google Drive folder link..."
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-emerald-500"
              />
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white hover:bg-emerald-500 transition-colors"
              >
                Continue with Public Link
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>
      </main>

      <footer className="max-w-4xl w-full mx-auto text-center text-xs text-zinc-500 py-2">
        <Link href="/dashboard" className="hover:text-zinc-300 transition-colors">
          Open Full Dashboard &amp; Advanced Tools
        </Link>
      </footer>
    </div>
  );
}
