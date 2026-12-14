"use client";

import React, { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Badge, Card, EmptyState, ErrorBanner } from "@/components/ui";
import { PersonItem, PhotoItem, api, thumbnailUrl } from "@/lib/api";

type Role = "ignore" | "and" | "or" | "not";

export default function MultiPersonSearchPage() {
  const [persons, setPersons] = useState<PersonItem[]>([]);
  const [roles, setRoles] = useState<Record<string, Role>>({});
  const [sortBy, setSortBy] = useState("date_desc");
  const [results, setResults] = useState<PhotoItem[]>([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .listPersons()
      .then(setPersons)
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load persons"));
  }, []);

  const cycleRole = (id: string) => {
    const order: Role[] = ["ignore", "and", "or", "not"];
    const curr = roles[id] || "ignore";
    const next = order[(order.indexOf(curr) + 1) % order.length];
    setRoles((prev) => ({ ...prev, [id]: next }));
  };

  const runSearch = async () => {
    setSearching(true);
    setError(null);
    const include_all = Object.entries(roles).filter(([, r]) => r === "and").map(([id]) => id);
    const include_any = Object.entries(roles).filter(([, r]) => r === "or").map(([id]) => id);
    const exclude = Object.entries(roles).filter(([, r]) => r === "not").map(([id]) => id);
    try {
      const res = await api.searchPersons({
        include_all,
        include_any,
        exclude,
        sort_by: sortBy,
      });
      setResults(res.results);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Search failed");
    } finally {
      setSearching(false);
    }
  };

  return (
    <AppShell
      title="Multi-Person Search"
      subtitle="Click people to cycle AND (must appear), OR (any), NOT (exclude)"
    >
      {error && <div className="mb-4"><ErrorBanner message={error} /></div>}

      <Card className="p-5 mb-6">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
          <div className="text-sm font-semibold">Boolean Person Builder</div>
          <div className="flex items-center gap-3">
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-1.5 text-sm"
            >
              <option value="date_desc">Newest First</option>
              <option value="date_asc">Oldest First</option>
              <option value="quality_desc">Best Quality</option>
              <option value="confidence_desc">Highest Confidence</option>
            </select>
            <button
              onClick={runSearch}
              disabled={searching}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-500 disabled:opacity-50"
            >
              <Search className="h-4 w-4" /> {searching ? "Searching..." : "Search Photos"}
            </button>
          </div>
        </div>

        {persons.length === 0 ? (
          <p className="text-sm text-zinc-500">No people available. Cluster faces first.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {persons.map((p) => {
              const role = roles[p.id] || "ignore";
              const cls = {
                ignore: "border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400",
                and: "border-emerald-500 bg-emerald-500/15 text-emerald-500",
                or: "border-blue-500 bg-blue-500/15 text-blue-500",
                not: "border-rose-500 bg-rose-500/15 text-rose-500",
              }[role];
              return (
                <button
                  key={p.id}
                  onClick={() => cycleRole(p.id)}
                  className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${cls}`}
                >
                  {role !== "ignore" && <span className="uppercase font-bold mr-1">{role}:</span>}
                  {p.name}
                </button>
              );
            })}
          </div>
        )}
      </Card>

      {results.length === 0 ? (
        <EmptyState
          title="No matching photos yet"
          description="Select people above (AND / OR / NOT) and click Search Photos."
        />
      ) : (
        <div className="grid gap-4 grid-cols-2 sm:grid-cols-3 md:grid-cols-4">
          {results.map((photo) => {
            const pid = photo.photo_id || photo.id || "";
            return (
              <Card key={pid} className="overflow-hidden">
                <div className="aspect-square bg-zinc-900">
                  <img
                    src={thumbnailUrl(pid)}
                    alt={photo.file_name}
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="p-3 flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-medium">{photo.file_name}</span>
                  {photo.quality_score != null && (
                    <Badge>{Math.round(photo.quality_score)}%</Badge>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </AppShell>
  );
}
