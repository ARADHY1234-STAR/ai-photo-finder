"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Activity, Cloud, FolderOpen, Images, Search, Sparkles, Users } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Badge, Card, ErrorBanner, Skeleton } from "@/components/ui";
import { AlbumItem, CloudConnection, HealthResponse, PersonItem, api } from "@/lib/api";

export default function DashboardPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [albums, setAlbums] = useState<AlbumItem[]>([]);
  const [persons, setPersons] = useState<PersonItem[]>([]);
  const [connections, setConnections] = useState<CloudConnection[]>([]);

  useEffect(() => {
    Promise.all([
      api.health(),
      api.listAlbums(),
      api.listPersons(),
      api.listConnections(),
    ])
      .then(([h, a, p, c]) => {
        setHealth(h);
        setAlbums(a);
        setPersons(p);
        setConnections(c);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load dashboard"))
      .finally(() => setLoading(false));
  }, []);

  const totalPhotos = albums.reduce((acc, a) => acc + a.photo_count, 0);

  return (
    <AppShell
      title="Dashboard"
      subtitle="System health, indexed albums, and AI recognition overview"
      actions={
        <Link
          href="/albums"
          className="rounded-lg bg-blue-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-blue-500 transition-colors"
        >
          + Scan Album
        </Link>
      }
    >
      {error && <ErrorBanner message={error} />}

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Skeleton />
          <Skeleton />
          <Skeleton />
          <Skeleton />
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="p-5">
              <div className="flex items-center justify-between text-zinc-500 text-xs font-medium">
                <span>INDEXED PHOTOS</span>
                <Images className="h-4 w-4 text-blue-500" />
              </div>
              <div className="mt-2 text-3xl font-bold">{totalPhotos}</div>
              <div className="mt-1 text-xs text-zinc-500">Across {albums.length} albums</div>
            </Card>

            <Card className="p-5">
              <div className="flex items-center justify-between text-zinc-500 text-xs font-medium">
                <span>DETECTED PEOPLE</span>
                <Users className="h-4 w-4 text-emerald-500" />
              </div>
              <div className="mt-2 text-3xl font-bold">{persons.length}</div>
              <div className="mt-1 text-xs text-zinc-500">
                {persons.filter((p) => p.is_named).length} named
              </div>
            </Card>

            <Card className="p-5">
              <div className="flex items-center justify-between text-zinc-500 text-xs font-medium">
                <span>CLOUD ACCOUNTS</span>
                <Cloud className="h-4 w-4 text-indigo-500" />
              </div>
              <div className="mt-2 text-3xl font-bold">{connections.length}</div>
              <div className="mt-1 text-xs text-zinc-500">OAuth 2.0 encrypted</div>
            </Card>

            <Card className="p-5">
              <div className="flex items-center justify-between text-zinc-500 text-xs font-medium">
                <span>BACKEND STATUS</span>
                <Activity className="h-4 w-4 text-amber-500" />
              </div>
              <div className="mt-2 flex items-center gap-2">
                <Badge variant={health?.status === "ok" ? "success" : "warning"}>
                  {health?.status === "ok" ? "Healthy" : "Degraded"}
                </Badge>
              </div>
              <div className="mt-2 text-xs text-zinc-500">
                DB &amp; Redis {health?.services.database.healthy && health?.services.redis.healthy ? "online" : "check"}
              </div>
            </Card>
          </div>

          <div className="mt-8 grid gap-6 lg:grid-cols-2">
            <Card className="p-6">
              <h2 className="text-base font-semibold mb-4">Quick Workflows</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                <Link
                  href="/albums"
                  className="flex items-center gap-3 rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 hover:bg-zinc-50 dark:hover:bg-zinc-800/50 transition-colors"
                >
                  <FolderOpen className="h-5 w-5 text-blue-500" />
                  <div>
                    <div className="text-sm font-medium">Ingest Photos</div>
                    <div className="text-xs text-zinc-500">Local or Google Drive</div>
                  </div>
                </Link>
                <Link
                  href="/faces"
                  className="flex items-center gap-3 rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 hover:bg-zinc-50 dark:hover:bg-zinc-800/50 transition-colors"
                >
                  <Users className="h-5 w-5 text-emerald-500" />
                  <div>
                    <div className="text-sm font-medium">Cluster &amp; Name Faces</div>
                    <div className="text-xs text-zinc-500">HDBSCAN person gallery</div>
                  </div>
                </Link>
                <Link
                  href="/search/people"
                  className="flex items-center gap-3 rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 hover:bg-zinc-50 dark:hover:bg-zinc-800/50 transition-colors"
                >
                  <Search className="h-5 w-5 text-purple-500" />
                  <div>
                    <div className="text-sm font-medium">Multi-Person Search</div>
                    <div className="text-xs text-zinc-500">AND / OR / NOT queries</div>
                  </div>
                </Link>
                <Link
                  href="/search/ai"
                  className="flex items-center gap-3 rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 hover:bg-zinc-50 dark:hover:bg-zinc-800/50 transition-colors"
                >
                  <Sparkles className="h-5 w-5 text-amber-500" />
                  <div>
                    <div className="text-sm font-medium">AI Visual Search</div>
                    <div className="text-xs text-zinc-500">Selfie &amp; semantic search</div>
                  </div>
                </Link>
              </div>
            </Card>

            <Card className="p-6">
              <h2 className="text-base font-semibold mb-4">Recent Albums</h2>
              {albums.length === 0 ? (
                <p className="text-sm text-zinc-500">
                  No albums scanned yet. Head to Albums &amp; Sources to scan your first folder.
                </p>
              ) : (
                <div className="space-y-3">
                  {albums.slice(0, 5).map((album) => (
                    <div
                      key={album.id}
                      className="flex items-center justify-between rounded-lg border border-zinc-200 dark:border-zinc-800 px-4 py-3"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium">{album.name}</div>
                        <div className="text-xs text-zinc-500">
                          {album.provider} · {album.photo_count} photos
                        </div>
                      </div>
                      <Badge variant={album.status === "completed" ? "success" : "warning"}>
                        {album.status}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </>
      )}
    </AppShell>
  );
}
