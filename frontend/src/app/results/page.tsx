"use client";

import React, { useEffect, useState } from "react";
import { Check, CheckSquare, Cloud, Copy, Download, ExternalLink, Layers, Loader2, Square, Trash2 } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Badge, Card, EmptyState, ErrorBanner, LoadingProgressBar, Skeleton } from "@/components/ui";
import { PhotoItem, api, thumbnailUrl } from "@/lib/api";

export default function ResultsGalleryPage() {
  const [photos, setPhotos] = useState<PhotoItem[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [exportingDrive, setExportingDrive] = useState(false);
  const [driveShareUrl, setDriveShareUrl] = useState<string | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);

  useEffect(() => {
    api
      .listPhotos()
      .then((res) => setPhotos(res.photos))
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load photos"))
      .finally(() => setLoading(false));
  }, []);

  const toggle = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSaveCollection = async () => {
    if (selected.size === 0) return;
    const name = window.prompt("Collection name:");
    if (!name?.trim()) return;
    try {
      const res = await api.createCollection(name.trim(), "", Array.from(selected));
      setStatusMsg(`Saved collection "${res.name}" (${res.photo_count} photos).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save collection");
    }
  };

  const handleZip = async () => {
    if (selected.size === 0) return;
    try {
      const blob = await api.downloadZip(Array.from(selected));
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "selected_photos.zip";
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "ZIP export failed");
    }
  };

  const handleDriveExport = async () => {
    if (selected.size === 0) return;
    const folderName = window.prompt(
      "Google Drive destination folder name:",
      `AI Photo Finder (${new Date().toISOString().slice(0, 10)})`
    );
    if (!folderName?.trim()) return;
    setExportingDrive(true);
    setError(null);
    setDriveShareUrl(null);
    try {
      const res = await api.exportToGoogleDrive(Array.from(selected), folderName.trim(), true, "writer");
      setDriveShareUrl(res.share_url);
      setStatusMsg(
        `Exported ${res.exported_count} photo(s) to "${res.destination_folder_name}" with open edit access.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Google Drive export failed");
    } finally {
      setExportingDrive(false);
    }
  };

  const handleDeleteSelected = async () => {
    if (selected.size === 0) return;
    if (!window.confirm(`Delete ${selected.size} selected photo(s) from the index?`)) return;
    setError(null);
    try {
      await Promise.all(Array.from(selected).map((id) => api.deletePhoto(id)));
      setPhotos((prev) => prev.filter((p) => !selected.has(p.id || p.photo_id || "")));
      setStatusMsg(`Deleted ${selected.size} photo(s).`);
      setSelected(new Set());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete selected photos");
    }
  };

  return (
    <AppShell
      title="All Indexed Photos"
      subtitle="Shows all scanned/uploaded photos in your session (for matched-only results, use Find by Selfie or AI Search)"
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              setSelected(
                selected.size === photos.length
                  ? new Set()
                  : new Set(photos.map((p) => p.id || p.photo_id || "").filter(Boolean))
              )
            }
            disabled={photos.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 px-3 py-2 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40"
          >
            {selected.size === photos.length && photos.length > 0 ? "Clear Selection" : "Select All"}
          </button>
          <button
            onClick={handleDriveExport}
            disabled={selected.size === 0 || exportingDrive}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-medium text-white hover:bg-emerald-500 disabled:opacity-40"
          >
            {exportingDrive ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Cloud className="h-3.5 w-3.5" />}
            Export to Drive ({selected.size})
          </button>
          <button
            onClick={handleSaveCollection}
            disabled={selected.size === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 px-3 py-2 text-xs font-medium disabled:opacity-40"
          >
            <Layers className="h-3.5 w-3.5" /> Save Collection ({selected.size})
          </button>
          <button
            onClick={handleZip}
            disabled={selected.size === 0}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-medium text-white disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" /> Download ZIP
          </button>
          <button
            onClick={handleDeleteSelected}
            disabled={selected.size === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 px-3 py-2 text-xs font-medium text-rose-500 hover:bg-rose-500/10 disabled:opacity-40"
          >
            <Trash2 className="h-3.5 w-3.5" /> Delete
          </button>
        </div>
      }
    >
      {error && <div className="mb-4"><ErrorBanner message={error} /></div>}
      {exportingDrive && (
        <div className="mb-4">
          <LoadingProgressBar
            label="Exporting selected photos to Google Drive..."
            hint="Creating Drive folder and uploading photos."
          />
        </div>
      )}
      {statusMsg && (
        <div className="mb-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-500">
          {statusMsg}
        </div>
      )}
      {driveShareUrl && (
        <div className="mb-4 rounded-xl border border-blue-500/30 bg-blue-500/10 px-4 py-3 text-sm flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="font-semibold text-blue-400">
              Drive Folder Ready (Anyone with link can edit)
            </div>
            <a
              href={driveShareUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs text-blue-300 underline break-all"
            >
              {driveShareUrl} <ExternalLink className="h-3 w-3" />
            </a>
          </div>
          <button
            type="button"
            onClick={async () => {
              await navigator.clipboard.writeText(driveShareUrl);
              setCopiedUrl(true);
              setTimeout(() => setCopiedUrl(false), 2000);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-blue-500/40 px-3 py-1.5 text-xs font-medium text-blue-300 hover:bg-blue-500/20"
          >
            {copiedUrl ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copiedUrl ? "Copied!" : "Copy Link"}
          </button>
        </div>
      )}

      {loading ? (
        <div className="grid gap-4 grid-cols-2 sm:grid-cols-3 md:grid-cols-4">
          <Skeleton className="h-52" />
          <Skeleton className="h-52" />
          <Skeleton className="h-52" />
          <Skeleton className="h-52" />
        </div>
      ) : photos.length === 0 ? (
        <EmptyState
          title="No photos indexed yet"
          description="Scan a local folder or Google Drive folder first."
        />
      ) : (
        <div className="grid gap-4 grid-cols-2 sm:grid-cols-3 md:grid-cols-4">
          {photos.map((p) => {
            const id = p.id || p.photo_id || "";
            const isSel = selected.has(id);
            return (
              <Card
                key={id}
                className={`overflow-hidden cursor-pointer transition-all ${
                  isSel ? "ring-2 ring-blue-500" : ""
                }`}
              >
                <div onClick={() => toggle(id)} className="relative aspect-square bg-zinc-900">
                  <img
                    src={thumbnailUrl(id)}
                    alt={p.file_name}
                    className="h-full w-full object-cover"
                  />
                  <div className="absolute top-2 right-2 rounded-md bg-black/60 p-1 text-white">
                    {isSel ? <CheckSquare className="h-4 w-4 text-blue-400" /> : <Square className="h-4 w-4" />}
                  </div>
                </div>
                <div className="p-3 flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-medium">{p.file_name}</span>
                  {p.quality_score != null && <Badge>{Math.round(p.quality_score)}%</Badge>}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </AppShell>
  );
}
