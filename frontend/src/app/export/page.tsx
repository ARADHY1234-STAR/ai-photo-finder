"use client";

import React, { useEffect, useState } from "react";
import { Cloud, Download, ExternalLink } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Card, ErrorBanner } from "@/components/ui";
import { PhotoItem, api } from "@/lib/api";

export default function ExportPage() {
  const [photos, setPhotos] = useState<PhotoItem[]>([]);
  const [folderName, setFolderName] = useState("AI Photo Finder Export");
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .listPhotos(undefined, 50)
      .then((res) => setPhotos(res.photos))
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load photos"));
  }, []);

  const photoIds = photos.map((p) => p.id || p.photo_id || "").filter(Boolean);

  const exportDrive = async () => {
    if (photoIds.length === 0) return;
    setExporting(true);
    setError(null);
    try {
      const res = await api.exportToGoogleDrive(photoIds, folderName, true);
      setShareUrl(res.share_url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Google Drive export failed");
    } finally {
      setExporting(false);
    }
  };

  const exportOneDrive = async () => {
    if (photoIds.length === 0) return;
    setExporting(true);
    setError(null);
    try {
      const res = await api.exportToOneDrive(photoIds, folderName, true, "edit");
      setShareUrl(res.share_url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "OneDrive export failed");
    } finally {
      setExporting(false);
    }
  };

  const exportZip = async () => {
    if (photoIds.length === 0) return;
    setExporting(true);
    setError(null);
    try {
      const blob = await api.downloadZip(photoIds, `${folderName}.zip`);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${folderName}.zip`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "ZIP export failed");
    } finally {
      setExporting(false);
    }
  };

  return (
    <AppShell
      title="Export & Sharing"
      subtitle="Export matched photos directly to Google Drive folders or download as a ZIP archive"
    >
      {error && <div className="mb-4"><ErrorBanner message={error} /></div>}

      <Card className="p-6 max-w-2xl">
        <div className="mb-4">
          <label className="block text-sm font-medium mb-1.5">Destination Folder / Archive Name</label>
          <input
            type="text"
            value={folderName}
            onChange={(e) => setFolderName(e.target.value)}
            className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2 text-sm"
          />
          <p className="mt-1.5 text-xs text-zinc-500">
            Ready to export {photoIds.length} indexed photos.
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            onClick={exportDrive}
            disabled={exporting || photoIds.length === 0}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-500 disabled:opacity-50"
          >
            <Cloud className="h-4 w-4" /> Export to Google Drive
          </button>

          <button
            onClick={exportOneDrive}
            disabled={exporting || photoIds.length === 0}
            className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-sky-500 disabled:opacity-50"
          >
            <Cloud className="h-4 w-4" /> Export to OneDrive
          </button>

          <button
            onClick={exportZip}
            disabled={exporting || photoIds.length === 0}
            className="inline-flex items-center gap-2 rounded-lg border border-zinc-300 dark:border-zinc-700 px-4 py-2.5 text-sm font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-50"
          >
            <Download className="h-4 w-4" /> Download ZIP
          </button>
        </div>

        {shareUrl && (
          <div className="mt-5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm">
            <div className="font-medium text-emerald-500 mb-1">
              Google Drive Folder Created (Anyone with link can edit)
            </div>
            <a
              href={shareUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-blue-400 underline break-all"
            >
              {shareUrl} <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        )}
      </Card>
    </AppShell>
  );
}
