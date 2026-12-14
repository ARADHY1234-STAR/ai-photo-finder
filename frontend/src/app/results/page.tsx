"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Check, CheckCircle2, Copy, ExternalLink } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Lightbox, type LightboxPhoto } from "@/components/Lightbox";
import { PhotoTile } from "@/components/PhotoTile";
import { SelectionBar } from "@/components/SelectionBar";
import {
  Button,
  EmptyState,
  ErrorBanner,
  LoadingProgressBar,
  Skeleton,
  useToast,
} from "@/components/ui";
import { PhotoItem, api } from "@/lib/api";

export default function ResultsGalleryPage() {
  const { toast } = useToast();

  const [photos, setPhotos] = useState<PhotoItem[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [exportingDrive, setExportingDrive] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [driveShareUrl, setDriveShareUrl] = useState<string | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  useEffect(() => {
    api
      .listPhotos()
      .then((res) => setPhotos(res.photos))
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load photos"))
      .finally(() => setLoading(false));
  }, []);

  const toggle = useCallback((id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const handleSaveCollection = async () => {
    if (selected.size === 0) return;
    const name = window.prompt("Collection name:");
    if (!name?.trim()) return;
    try {
      const res = await api.createCollection(name.trim(), "", Array.from(selected));
      const msg = `Saved collection "${res.name}" (${res.photo_count} photos).`;
      setStatusMsg(msg);
      toast({ title: "Collection saved", description: msg, variant: "success" });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to save collection";
      setError(msg);
      toast({ title: "Save failed", description: msg, variant: "error" });
    }
  };

  const handleZip = async () => {
    if (selected.size === 0) return;
    setDownloadingZip(true);
    try {
      const blob = await api.downloadZip(Array.from(selected));
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "selected_photos.zip";
      a.click();
      URL.revokeObjectURL(url);
      toast({
        title: "ZIP downloaded",
        description: `Archived ${selected.size} photo(s).`,
        variant: "success",
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "ZIP export failed";
      setError(msg);
      toast({ title: "ZIP failed", description: msg, variant: "error" });
    } finally {
      setDownloadingZip(false);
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
      const res = await api.exportToGoogleDrive(
        Array.from(selected),
        folderName.trim(),
        true,
        "writer"
      );
      setDriveShareUrl(res.share_url);
      const msg = `Exported ${res.exported_count} photo(s) to "${res.destination_folder_name}" with open edit access.`;
      setStatusMsg(msg);
      toast({ title: "Exported to Google Drive", description: msg, variant: "success" });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Google Drive export failed";
      setError(msg);
      toast({ title: "Google Drive export failed", description: msg, variant: "error" });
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
      const msg = `Deleted ${selected.size} photo(s).`;
      setStatusMsg(msg);
      toast({ title: "Photos removed", description: msg, variant: "info" });
      setSelected(new Set());
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to delete selected photos";
      setError(msg);
      toast({ title: "Delete failed", description: msg, variant: "error" });
    }
  };

  const allPhotoIds = useMemo(
    () => photos.map((p) => p.id || p.photo_id || "").filter(Boolean),
    [photos]
  );

  const lightboxPhotos: LightboxPhoto[] = useMemo(
    () =>
      photos
        .map((p) => {
          const id = p.id || p.photo_id || "";
          if (!id) return null;
          return {
            id,
            fileName: p.file_name,
            confidence: p.quality_score != null ? p.quality_score / 100 : null,
            confidenceLabel:
              p.quality_score != null ? `Quality ${Math.round(p.quality_score)}%` : undefined,
            subtitle: p.camera_model || undefined,
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null),
    [photos]
  );

  return (
    <AppShell
      title="All Indexed Photos"
      subtitle="Shows all scanned/uploaded photos in your session (for matched-only results, use Find by Selfie or AI Search)"
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() =>
              setSelected(
                selected.size === photos.length ? new Set() : new Set(allPhotoIds)
              )
            }
            disabled={photos.length === 0}
          >
            {selected.size === photos.length && photos.length > 0
              ? "Clear Selection"
              : "Select All"}
          </Button>
        </div>
      }
    >
      {error && (
        <div className="mb-4">
          <ErrorBanner message={error} onDismiss={() => setError(null)} />
        </div>
      )}
      {exportingDrive && (
        <div className="mb-4">
          <LoadingProgressBar
            label="Exporting selected photos to Google Drive..."
            hint="Creating Drive folder and uploading photos."
          />
        </div>
      )}
      {statusMsg && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-600 dark:text-emerald-400">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}
      {driveShareUrl && (
        <div className="mb-4 rounded-2xl border border-blue-500/30 bg-blue-500/10 px-4 py-3 text-sm flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="font-semibold text-blue-600 dark:text-blue-400">
              Drive Folder Ready (Anyone with link can edit)
            </div>
            <a
              href={driveShareUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs text-blue-500 dark:text-blue-300 underline break-all"
            >
              {driveShareUrl} <ExternalLink className="h-3 w-3 shrink-0" />
            </a>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={async () => {
              await navigator.clipboard.writeText(driveShareUrl);
              setCopiedUrl(true);
              toast({ title: "Share link copied", variant: "success" });
              setTimeout(() => setCopiedUrl(false), 2000);
            }}
            icon={
              copiedUrl ? (
                <Check className="h-3.5 w-3.5 text-emerald-500" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )
            }
          >
            {copiedUrl ? "Copied!" : "Copy Link"}
          </Button>
        </div>
      )}

      {loading ? (
        <div className="grid gap-4 grid-cols-2 sm:grid-cols-3 md:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="rounded-2xl border border-zinc-200 dark:border-zinc-800 overflow-hidden bg-white dark:bg-zinc-900/50"
            >
              <Skeleton className="aspect-square w-full rounded-none" />
              <div className="p-3 flex items-center justify-between gap-2">
                <Skeleton className="h-3 w-24 rounded-md" />
                <Skeleton className="h-4 w-10 rounded-full" />
              </div>
            </div>
          ))}
        </div>
      ) : photos.length === 0 ? (
        <EmptyState
          illustration="/assets/empty/empty-gallery.webp"
          title="No photos indexed yet"
          description="Scan a local folder or Google Drive folder first."
        />
      ) : (
        <div className="grid gap-4 grid-cols-2 sm:grid-cols-3 md:grid-cols-4">
          {photos.map((p, idx) => {
            const id = p.id || p.photo_id || "";
            return (
              <PhotoTile
                key={id}
                id={id}
                fileName={p.file_name}
                confidence={p.quality_score != null ? p.quality_score / 100 : undefined}
                confidenceLabel={
                  p.quality_score != null ? `${Math.round(p.quality_score)}%` : undefined
                }
                selected={selected.has(id)}
                onToggleSelect={toggle}
                onOpenLightbox={() => setLightboxIndex(idx)}
              />
            );
          })}
        </div>
      )}

      <SelectionBar
        selectedCount={selected.size}
        totalCount={allPhotoIds.length}
        onClear={() => setSelected(new Set())}
        onSelectAll={() => setSelected(new Set(allPhotoIds))}
        onExportDrive={handleDriveExport}
        onSaveCollection={handleSaveCollection}
        onDownloadZip={handleZip}
        onDeleteSelected={handleDeleteSelected}
        exporting={exportingDrive}
        downloadingZip={downloadingZip}
      />

      <Lightbox
        photos={lightboxPhotos}
        activeIndex={lightboxIndex}
        onClose={() => setLightboxIndex(null)}
        onNavigate={setLightboxIndex}
        selectedIds={selected}
        onToggleSelect={toggle}
      />
    </AppShell>
  );
}
