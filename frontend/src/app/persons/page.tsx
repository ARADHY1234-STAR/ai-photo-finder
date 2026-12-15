"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Edit2, Trash2, Users } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Badge, Button, Card, EmptyState, ErrorBanner, Skeleton } from "@/components/ui";
import { PersonItem, api, faceCropUrl } from "@/lib/api";

export default function PersonsPage() {
  const [persons, setPersons] = useState<PersonItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | "named" | "unnamed">("all");

  const load = () => {
    setLoading(true);
    api
      .listPersons()
      .then(setPersons)
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load people"))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const rename = async (p: PersonItem) => {
    const val = window.prompt(`Rename ${p.name} (using an existing name merges them):`, p.is_named ? p.name : "");
    if (!val || !val.trim()) return;
    await api.renamePerson(p.id, val.trim());
    load();
  };

  const remove = async (p: PersonItem) => {
    if (!window.confirm(`Delete "${p.name}"? (Its faces will become unassigned.)`)) return;
    try {
      await api.deletePerson(p.id);
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete person");
    }
  };

  const filtered = persons.filter((p) => {
    if (filter === "named") return p.is_named;
    if (filter === "unnamed") return !p.is_named;
    return true;
  });

  return (
    <AppShell
      title="Person Management"
      subtitle="Name, organize, and inspect all recognized individuals"
      actions={
        <div className="flex rounded-lg border border-zinc-200 dark:border-zinc-800 p-0.5 text-xs">
          {(["all", "named", "unnamed"] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setFilter(tab)}
              className={`rounded-md px-3 py-1.5 capitalize ${
                filter === tab ? "bg-blue-600 text-white" : "text-zinc-500"
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      }
    >
      {error && <ErrorBanner message={error} />}
      {loading ? (
        <Skeleton />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No people found"
          description="Try changing the filter or clustering faces first."
          action={
            <Link href="/faces">
              <Button variant="primary" size="md">
                Open Face Discovery
              </Button>
            </Link>
          }
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((p) => (
            <Card key={p.id} className="p-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="h-12 w-12 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden shrink-0 flex items-center justify-center">
                  {p.cover_face_id ? (
                    <img src={faceCropUrl(p.cover_face_id)} alt={p.name} className="h-full w-full object-cover" />
                  ) : (
                    <Users className="h-5 w-5 text-zinc-400" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="font-semibold truncate">{p.name}</div>
                  <div className="text-xs text-zinc-500">{p.face_count} detections</div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Badge variant={p.is_named ? "success" : "default"}>
                  {p.is_named ? "Named" : "Temp"}
                </Badge>
                <button
                  onClick={() => rename(p)}
                  className="rounded-lg border border-zinc-200 dark:border-zinc-800 p-2 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  title="Rename or merge"
                >
                  <Edit2 className="h-3.5 w-3.5" />
                </button>
                <button
                  onClick={() => remove(p)}
                  className="rounded-lg border border-rose-500/30 p-2 text-rose-500 hover:bg-rose-500/10"
                  title="Delete person"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </AppShell>
  );
}
