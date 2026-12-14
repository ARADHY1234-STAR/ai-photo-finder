"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, Cloud, Shield } from "lucide-react";
import { api } from "@/lib/api";

export default function AuthPage() {
  const handleGoogleConnect = async () => {
    try {
      const { auth_url } = await api.googleLoginUrl();
      window.location.href = auth_url;
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to start Google OAuth");
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-zinc-950 text-zinc-100 p-6">
      <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-900/70 p-8 shadow-xl">
        <div className="flex items-center gap-2.5 mb-6">
          <div className="h-9 w-9 rounded-lg bg-blue-600 flex items-center justify-center font-bold">
            AI
          </div>
          <div>
            <h1 className="text-lg font-semibold">AI Photo Finder</h1>
            <p className="text-xs text-zinc-400">Workspace Authentication</p>
          </div>
        </div>

        <p className="text-sm text-zinc-400 mb-6">
          Continue with your local workspace or connect a cloud storage provider via OAuth 2.0.
        </p>

        <div className="space-y-3">
          <Link
            href="/dashboard"
            className="flex w-full items-center justify-between rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-500 transition-colors"
          >
            <span className="flex items-center gap-2">
              <Shield className="h-4 w-4" /> Continue as Local Workspace
            </span>
            <ArrowRight className="h-4 w-4" />
          </Link>

          <button
            onClick={handleGoogleConnect}
            className="flex w-full items-center justify-between rounded-xl border border-zinc-700 bg-zinc-800/70 px-4 py-3 text-sm font-medium text-zinc-200 hover:bg-zinc-800 transition-colors"
          >
            <span className="flex items-center gap-2">
              <Cloud className="h-4 w-4 text-blue-400" /> Connect Google Drive OAuth
            </span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
