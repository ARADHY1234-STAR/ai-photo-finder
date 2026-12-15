"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Layers, Link as LinkIcon } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Badge, Button, Card, EmptyState, ErrorBanner, Skeleton } from "@/components/ui";
import { CollectionItem, api } from "@/lib/api";

export default function CollectionsPage() {
  const [collections, setCollections] = useState<CollectionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .listCollections()
      .then(setCollections)
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load collections"))
      .finally(() => setLoading(false));
  }, []);

  return (
    <AppShell
      title="Collections"
      subtitle="Curated photo sets ready for cloud export and sharing"
    >
      {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}
      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Skeleton className="h-32" />
          <Skeleton className="h-32" />
          <Skeleton className="h-32" />
        </div>
      ) : collections.length === 0 ? (
        <EmptyState
          illustration="/assets/empty/empty-gallery.webp"
          title="No collections yet"
          description="Select photos in the gallery and save them into a collection."
          action={
            <Link href="/results">
              <Button variant="primary" size="md">
                Browse Gallery
              </Button>
            </Link>
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {collections.map((c) => (
            <Card key={c.id} variant="interactive" className="p-5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-semibold min-w-0">
                  <Layers className="h-4 w-4 text-blue-500 shrink-0" />
                  <span className="truncate">{c.name}</span>
                </div>
                <Badge>{c.photo_count} photos</Badge>
              </div>
              {c.description && (
                <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">{c.description}</p>
              )}
              {c.share_token && (
                <div className="mt-4 flex items-center gap-1.5 text-xs text-zinc-400">
                  <LinkIcon className="h-3.5 w-3.5" /> Share token: {c.share_token.slice(0, 12)}...
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
    </AppShell>
  );
}
