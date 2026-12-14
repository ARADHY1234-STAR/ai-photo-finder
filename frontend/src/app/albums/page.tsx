"use client";

import React, { useEffect, useState } from "react";
import { Cloud, FolderOpen, Loader2, Trash2 } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Badge, Card, EmptyState, ErrorBanner, Skeleton } from "@/components/ui";
import { AlbumItem, api } from "@/lib/api";

export default function AlbumsPage() {
  const [albums, setAlbums] = useState<AlbumItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const [localPath, setLocalPath] = useState("");
  const [driveInput, setDriveInput] = useState("");
  const [oneDriveInput, setOneDriveInput] = useState("");

  const load = () => {
    setLoading(true);
    api
      .listAlbums()
      .then(setAlbums)
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load albums"))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const handleLocalScan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!localPath.trim()) return;
    setScanning(true);
    setError(null);
    setMessage(null);
    try {
      const res = await api.scanLocalFolder(localPath.trim());
      setMessage(`Local scan complete: ${JSON.stringify(res)}`);
      setLocalPath("");
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Local scan failed");
    } finally {
      setScanning(false);
    }
  };

  const handleDriveScan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!driveInput.trim()) return;
    setScanning(true);
    setError(null);
    setMessage(null);
    try {
      const res = await api.scanGoogleFolder(driveInput.trim(), undefined, false, true);
      if (res.async && typeof res.job_id === "string") {
        const done = await api.pollJobUntilDone(res.job_id, (j) => {
          setMessage(`Google Drive scan ${j.status}: ${j.processed_items}/${j.total_items || "?"} items`);
        });
        setMessage(`Google Drive scan complete: ${JSON.stringify(done.metadata_json || done)}`);
      } else {
        setMessage(`Google Drive scan complete: ${JSON.stringify(res)}`);
      }
      setDriveInput("");
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Google Drive scan failed");
    } finally {
      setScanning(false);
    }
  };

  const handleOneDriveScan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!oneDriveInput.trim()) return;
    setScanning(true);
    setError(null);
    setMessage(null);
    try {
      const res = await api.scanOneDriveFolder(oneDriveInput.trim(), undefined, true);
      if (res.async && typeof res.job_id === "string") {
        const done = await api.pollJobUntilDone(res.job_id, (j) => {
          setMessage(`OneDrive scan ${j.status}: ${j.processed_items}/${j.total_items || "?"} items`);
        });
        setMessage(`OneDrive scan complete: ${JSON.stringify(done.metadata_json || done)}`);
      } else {
        setMessage(`OneDrive scan complete: ${JSON.stringify(res)}`);
      }
      setOneDriveInput("");
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "OneDrive scan failed");
    } finally {
      setScanning(false);
    }
  };

  const handleDeleteAlbum = async (album: AlbumItem) => {
    if (!window.confirm(`Delete album "${album.name}" and all ${album.photo_count} of its indexed photos?`)) {
      return;
    }
    setError(null);
    try {
      await api.deleteAlbum(album.id);
      setMessage(`Deleted album "${album.name}".`);
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete album");
    }
  };

  return (
    <AppShell
      title="Albums & Sources"
      subtitle="Select local folders, Google Drive folders, or shared folder links to scan"
    >
      {error && <div className="mb-4"><ErrorBanner message={error} /></div>}
      {message && (
        <div className="mb-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-500">
          {message}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3 mb-8">
        <Card className="p-6">
          <div className="flex items-center gap-2 font-semibold mb-3">
            <FolderOpen className="h-4 w-4 text-blue-500" /> Scan Local Folder
          </div>
          <form onSubmit={handleLocalScan} className="flex gap-2">
            <input
              type="text"
              value={localPath}
              onChange={(e) => setLocalPath(e.target.value)}
              placeholder="e.g. D:\Photos\Vacation2026"
              className="flex-1 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={scanning}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-500 disabled:opacity-50"
            >
              {scanning && <Loader2 className="h-4 w-4 animate-spin" />} Scan
            </button>
          </form>
        </Card>

        <Card className="p-6">
          <div className="flex items-center gap-2 font-semibold mb-3">
            <Cloud className="h-4 w-4 text-emerald-500" /> Scan Google Drive Folder / Link
          </div>
          <form onSubmit={handleDriveScan} className="flex gap-2">
            <input
              type="text"
              value={driveInput}
              onChange={(e) => setDriveInput(e.target.value)}
              placeholder="Drive Folder ID or https://drive.google.com/drive/folders/..."
              className="flex-1 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={scanning}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
            >
              {scanning && <Loader2 className="h-4 w-4 animate-spin" />} Scan Drive
            </button>
          </form>
        </Card>

        <Card className="p-6">
          <div className="flex items-center gap-2 font-semibold mb-3">
            <Cloud className="h-4 w-4 text-sky-500" /> Scan OneDrive Folder / Link
          </div>
          <form onSubmit={handleOneDriveScan} className="flex gap-2">
            <input
              type="text"
              value={oneDriveInput}
              onChange={(e) => setOneDriveInput(e.target.value)}
              placeholder="OneDrive Folder ID or https://1drv.ms/..."
              className="flex-1 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={scanning}
              className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-500 disabled:opacity-50"
            >
              {scanning && <Loader2 className="h-4 w-4 animate-spin" />} Scan OneDrive
            </button>
          </form>
        </Card>
      </div>

      <h2 className="text-base font-semibold mb-3">Ingested Albums</h2>
      {loading ? (
        <Skeleton />
      ) : albums.length === 0 ? (
        <EmptyState
          title="No albums yet"
          description="Enter a local folder path or Google Drive folder link above to start ingesting photos."
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {albums.map((a) => (
            <Card key={a.id} className="p-5">
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-semibold truncate">{a.name}</h3>
                <Badge variant={a.status === "completed" ? "success" : "warning"}>{a.status}</Badge>
              </div>
              <p className="mt-1 text-xs text-zinc-500 truncate">{a.source_path_or_id}</p>
              <div className="mt-4 flex items-center justify-between text-xs text-zinc-400">
                <span>Provider: {a.provider} · {a.photo_count} photos</span>
                <button
                  onClick={() => handleDeleteAlbum(a)}
                  className="inline-flex items-center gap-1 rounded-md border border-rose-500/30 px-2 py-1 text-rose-500 hover:bg-rose-500/10"
                  title="Delete album and its photos"
                >
                  <Trash2 className="h-3 w-3" /> Delete
                </button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </AppShell>
  );
}
