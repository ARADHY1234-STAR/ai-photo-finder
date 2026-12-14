"use client";

import React, { useState } from "react";
import { Moon, ShieldCheck, Sun, Trash2 } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useTheme } from "@/components/ThemeProvider";
import { Badge, Card, ErrorBanner } from "@/components/ui";
import { API_BASE, api, getSessionId } from "@/lib/api";

export default function SettingsPage() {
  const { theme, toggleTheme } = useTheme();
  const [clearing, setClearing] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleClearSession = async () => {
    if (
      !window.confirm(
        "Delete all albums, face vectors, thumbnails, and cloud connections for this browser session?"
      )
    ) {
      return;
    }
    setClearing(true);
    setError(null);
    setStatusMsg(null);
    try {
      const res = await api.clearSession();
      setStatusMsg(
        `Session cleared (${res.albums_removed} album(s), ${res.files_removed} file(s) removed).`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to clear session data");
    } finally {
      setClearing(false);
    }
  };

  return (
    <AppShell
      title="Settings & Privacy"
      subtitle="Appearance, session isolation, TTL cleanup, and API configuration"
    >
      {error && <div className="mb-4"><ErrorBanner message={error} /></div>}
      {statusMsg && (
        <div className="mb-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-500">
          {statusMsg}
        </div>
      )}
      <div className="grid gap-6 max-w-3xl">
        <Card className="p-6 flex items-center justify-between">
          <div>
            <h2 className="font-semibold">Appearance Theme</h2>
            <p className="text-xs text-zinc-500 mt-1">Switch between dark and light workspace themes.</p>
          </div>
          <button
            onClick={toggleTheme}
            className="inline-flex items-center gap-2 rounded-lg border border-zinc-300 dark:border-zinc-700 px-4 py-2 text-sm font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            {theme === "dark" ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            {theme === "dark" ? "Dark Mode" : "Light Mode"}
          </button>
        </Card>

        <Card className="p-6">
          <div className="flex items-center justify-between mb-2">
            <h2 className="font-semibold flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-500" /> Session Isolation &amp; TTL Privacy
            </h2>
            <Badge variant="success">Active</Badge>
          </div>
          <p className="text-sm text-zinc-500 mb-3">
            Your workspace is isolated by session ID (<code className="text-xs">{getSessionId() || "ssr"}</code>).
            Uploaded selfies, cached downloads, and face vectors are automatically purged after TTL expiry,
            or you can wipe your session immediately below.
          </p>
          <button
            onClick={handleClearSession}
            disabled={clearing}
            className="inline-flex items-center gap-2 rounded-lg border border-rose-500/40 px-4 py-2 text-sm font-medium text-rose-500 hover:bg-rose-500/10 disabled:opacity-50"
          >
            <Trash2 className="h-4 w-4" /> {clearing ? "Clearing..." : "Clear My Session Data"}
          </button>
        </Card>

        <Card className="p-6">
          <h2 className="font-semibold mb-2">Backend API Endpoint</h2>
          <code className="block rounded-lg bg-zinc-100 dark:bg-zinc-800 px-3 py-2 text-xs">
            {API_BASE}
          </code>
        </Card>
      </div>
    </AppShell>
  );
}
