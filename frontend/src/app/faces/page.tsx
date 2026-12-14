"use client";

import React, { useEffect, useState } from "react";
import { Sparkles, Users } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Badge, Card, EmptyState, ErrorBanner, Skeleton } from "@/components/ui";
import { PersonItem, api, faceCropUrl } from "@/lib/api";

export default function FacesPage() {
  const [persons, setPersons] = useState<PersonItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [clustering, setClustering] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const load = () => {
    setLoading(true);
    api
      .listPersons()
      .then(setPersons)
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load faces"))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const runClustering = async () => {
    setClustering(true);
    setError(null);
    try {
      const res = await api.clusterPersons();
      setStatusMsg(
        `Clustered ${res.faces_clustered} faces into ${res.persons_created} people (${res.unclustered} singletons).`
      );
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Clustering failed");
    } finally {
      setClustering(false);
    }
  };

  const handleRename = async (person: PersonItem) => {
    const nextName = window.prompt(`Name for ${person.name}:`, person.is_named ? person.name : "");
    if (!nextName || !nextName.trim()) return;
    try {
      await api.renamePerson(person.id, nextName.trim());
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Rename failed");
    }
  };

  return (
    <AppShell
      title="Face Discovery Gallery"
      subtitle="Cluster detected faces with HDBSCAN and identify people"
      actions={
        <button
          onClick={runClustering}
          disabled={clustering}
          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-blue-500 disabled:opacity-50"
        >
          <Sparkles className="h-4 w-4" /> {clustering ? "Clustering..." : "Run Face Clustering"}
        </button>
      }
    >
      {error && <div className="mb-4"><ErrorBanner message={error} /></div>}
      {statusMsg && (
        <div className="mb-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-500">
          {statusMsg}
        </div>
      )}

      {loading ? (
        <div className="grid gap-4 grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          <Skeleton className="h-44" />
          <Skeleton className="h-44" />
          <Skeleton className="h-44" />
          <Skeleton className="h-44" />
        </div>
      ) : persons.length === 0 ? (
        <EmptyState
          title="No face clusters yet"
          description="Scan an album with face detection enabled, then click Run Face Clustering."
        />
      ) : (
        <div className="grid gap-4 grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {persons.map((person) => (
            <Card key={person.id} className="overflow-hidden group">
              <div className="aspect-square bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center overflow-hidden">
                {person.cover_face_id ? (
                  <img
                    src={faceCropUrl(person.cover_face_id)}
                    alt={person.name}
                    className="h-full w-full object-cover group-hover:scale-105 transition-transform"
                  />
                ) : (
                  <Users className="h-10 w-10 text-zinc-400" />
                )}
              </div>
              <div className="p-3">
                <div className="flex items-center justify-between gap-1">
                  <button
                    onClick={() => handleRename(person)}
                    className="truncate text-sm font-semibold hover:text-blue-500 text-left"
                    title="Click to rename"
                  >
                    {person.name}
                  </button>
                  <Badge variant={person.is_named ? "success" : "default"}>
                    {person.face_count}
                  </Badge>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </AppShell>
  );
}
