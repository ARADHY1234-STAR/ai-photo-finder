"use client";

import React, { useEffect, useState } from "react";
import { Cloud, RefreshCw, Trash2 } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Badge, Card, EmptyState, ErrorBanner, Skeleton } from "@/components/ui";
import { CloudConnection, api } from "@/lib/api";

export default function ConnectionsPage() {
  const [connections, setConnections] = useState<CloudConnection[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = () => {
    setLoading(true);
    api
      .listConnections()
      .then(setConnections)
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load connections"))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const connectGoogle = async () => {
    try {
      const { auth_url } = await api.googleLoginUrl();
      window.open(auth_url, "_blank", "noopener,noreferrer");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Google OAuth not configured");
    }
  };

  const connectMicrosoft = async () => {
    try {
      const { auth_url } = await api.microsoftLoginUrl();
      window.open(auth_url, "_blank", "noopener,noreferrer");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Microsoft Entra ID OAuth not configured");
    }
  };

  const disconnect = async (id: string) => {
    try {
      await api.deleteConnection(id);
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to disconnect");
    }
  };

  return (
    <AppShell
      title="Cloud Connections"
      subtitle="Manage encrypted OAuth 2.0 connections to Google Drive and OneDrive"
      actions={
        <button
          onClick={load}
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 px-3 py-2 text-sm hover:bg-zinc-100 dark:hover:bg-zinc-800"
        >
          <RefreshCw className="h-4 w-4" /> Refresh
        </button>
      }
    >
      {error && <ErrorBanner message={error} />}

      <div className="grid gap-4 sm:grid-cols-2 mb-8">
        <Card className="p-6 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-blue-500/10 flex items-center justify-center">
              <Cloud className="h-5 w-5 text-blue-500" />
            </div>
            <div>
              <h3 className="font-semibold">Google Drive</h3>
              <p className="text-xs text-zinc-500">OAuth 2.0 · Read &amp; Export</p>
            </div>
          </div>
          <button
            onClick={connectGoogle}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-500"
          >
            Connect
          </button>
        </Card>

        <Card className="p-6 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-sky-500/10 flex items-center justify-center">
              <Cloud className="h-5 w-5 text-sky-500" />
            </div>
            <div>
              <h3 className="font-semibold">Microsoft OneDrive</h3>
              <p className="text-xs text-zinc-500">Entra ID OAuth 2.0 · Read &amp; Export</p>
            </div>
          </div>
          <button
            onClick={connectMicrosoft}
            className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-500"
          >
            Connect
          </button>
        </Card>
      </div>

      <h2 className="text-base font-semibold mb-3">Connected Accounts</h2>
      {loading ? (
        <Skeleton />
      ) : connections.length === 0 ? (
        <EmptyState
          title="No cloud accounts connected"
          description="Connect your Google Drive account above to browse folders and scan cloud albums."
        />
      ) : (
        <div className="space-y-3">
          {connections.map((conn) => (
            <Card key={conn.id} className="p-4 flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-medium">{conn.account_email || "Connected Account"}</span>
                  <Badge variant="success">{conn.provider}</Badge>
                </div>
                <div className="text-xs text-zinc-500 mt-1">Status: {conn.status}</div>
              </div>
              <button
                onClick={() => disconnect(conn.id)}
                className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 px-3 py-1.5 text-xs font-medium text-rose-500 hover:bg-rose-500/10"
              >
                <Trash2 className="h-3.5 w-3.5" /> Disconnect
              </button>
            </Card>
          ))}
        </div>
      )}
    </AppShell>
  );
}
