"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { RefreshCw } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Badge, Button, Card, EmptyState, ErrorBanner, Skeleton } from "@/components/ui";
import { JobItem, api } from "@/lib/api";

export default function ScansPage() {
  const [jobs, setJobs] = useState<JobItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = () => {
    setLoading(true);
    api
      .listJobs()
      .then(setJobs)
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load scan jobs"))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    const hasActive = jobs.some((j) => j.status === "queued" || j.status === "running");
    if (!hasActive) return;
    const timer = setInterval(() => {
      api.listJobs().then(setJobs).catch(() => {});
    }, 2500);
    return () => clearInterval(timer);
  }, [jobs]);

  return (
    <AppShell
      title="Scanning Progress"
      subtitle="Track ingestion, AI face detection, and export job history"
      actions={
        <Button
          variant="secondary"
          size="sm"
          onClick={load}
          icon={<RefreshCw className="h-4 w-4" />}
        >
          Refresh
        </Button>
      }
    >
      {error && <ErrorBanner message={error} />}
      {loading ? (
        <Skeleton />
      ) : jobs.length === 0 ? (
        <EmptyState
          title="No scan jobs recorded"
          description="Start scanning a local or cloud album to monitor real-time progress here."
          action={
            <Link href="/albums">
              <Button variant="primary" size="md">
                Scan a folder
              </Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-4">
          {jobs.map((job) => {
            const pct =
              job.total_items > 0
                ? Math.round((job.processed_items / job.total_items) * 100)
                : 0;
            return (
              <Card key={job.id} className="p-5">
                <div className="flex items-center justify-between mb-2">
                  <div>
                    <span className="font-semibold text-sm">{job.job_type}</span>
                    <span className="ml-2 text-xs text-zinc-500">{job.id.slice(0, 8)}</span>
                  </div>
                  <Badge
                    variant={
                      job.status === "completed"
                        ? "success"
                        : job.status === "failed"
                        ? "danger"
                        : "warning"
                    }
                  >
                    {job.status}
                  </Badge>
                </div>
                <div className="h-2 w-full rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                  <div
                    className="h-full bg-blue-600 transition-all"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <div className="mt-2 flex justify-between text-xs text-zinc-500">
                  <span>
                    {job.processed_items} / {job.total_items} items ({pct}%)
                  </span>
                  <span>Failed: {job.failed_items}</span>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </AppShell>
  );
}
