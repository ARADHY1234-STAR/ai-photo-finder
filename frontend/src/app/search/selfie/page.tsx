"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Camera,
  Check,
  CheckSquare,
  Cloud,
  Copy,
  Download,
  ExternalLink,
  Layers,
  Loader2,
  RefreshCw,
  Search,
  Square,
  Upload,
  Users,
  VideoOff,
  X,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Badge, Card, EmptyState, ErrorBanner, LoadingProgressBar } from "@/components/ui";
import { AlbumItem, JobItem, api, thumbnailUrl } from "@/lib/api";

interface SelfieItem {
  id: string;
  file: File;
  previewUrl: string;
}

interface MatchedPhoto {
  photo_id: string;
  album_id: string;
  file_name: string;
  quality_score: number | null;
  min_similarity: number;
  avg_similarity: number;
}

export default function SelfieFinderPage() {
  const [albums, setAlbums] = useState<AlbumItem[]>([]);
  const [selectedAlbumId, setSelectedAlbumId] = useState<string>("");
  const [driveUrl, setDriveUrl] = useState("");
  const [usePublicApiKey, setUsePublicApiKey] = useState(false);
  const [scanningDrive, setScanningDrive] = useState(false);
  const [scanJob, setScanJob] = useState<JobItem | null>(null);

  const [selfies, setSelfies] = useState<SelfieItem[]>([]);
  const [minSimilarity, setMinSimilarity] = useState(0.35);
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<MatchedPhoto[]>([]);
  const [selectedPhotos, setSelectedPhotos] = useState<Set<string>>(new Set());
  const [lastMode, setLastMode] = useState<"single" | "co_occurrence" | null>(null);

  const [cameraOpen, setCameraOpen] = useState(false);
  const [facingMode, setFacingMode] = useState<"user" | "environment">("user");
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [exportingDrive, setExportingDrive] = useState(false);
  const [driveShareUrl, setDriveShareUrl] = useState<string | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const driveParam = params.get("drive");
    const publicParam = params.get("public");
    if (driveParam) {
      setDriveUrl(driveParam);
    }
    if (publicParam === "1" || publicParam === "true") {
      setUsePublicApiKey(true);
    }

    api
      .listAlbums()
      .then(setAlbums)
      .catch(() => {});
    return () => {
      stopCamera();
    };
  }, []);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  };

  const startCamera = async (mode: "user" | "environment" = facingMode) => {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Browser camera capture (getUserMedia) is not supported here.");
      return;
    }
    stopCamera();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: mode, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not access camera.");
    }
  };

  const toggleFacingMode = () => {
    const next = facingMode === "user" ? "environment" : "user";
    setFacingMode(next);
    if (cameraOpen) {
      startCamera(next);
    }
  };

  const captureFromWebcam = () => {
    if (!videoRef.current || selfies.length >= 5) return;
    const video = videoRef.current;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], `webcam_selfie_${Date.now()}.jpg`, {
          type: "image/jpeg",
        });
        const previewUrl = URL.createObjectURL(blob);
        setSelfies((prev) =>
          prev.length >= 5 ? prev : [...prev, { id: `${Date.now()}-${Math.random()}`, file, previewUrl }]
        );
      },
      "image/jpeg",
      0.92
    );
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const incoming = Array.from(e.target.files || []);
    if (incoming.length === 0) return;
    setError(null);
    const remaining = 5 - selfies.length;
    if (incoming.length > remaining) {
      setError(`You can add up to 5 reference selfies (only ${remaining} slot(s) left).`);
    }
    const toAdd = incoming.slice(0, remaining).map((file) => ({
      id: `${Date.now()}-${Math.random()}`,
      file,
      previewUrl: URL.createObjectURL(file),
    }));
    setSelfies((prev) => [...prev, ...toAdd]);
    e.target.value = "";
  };

  const removeSelfie = (id: string) => {
    setSelfies((prev) => {
      const target = prev.find((s) => s.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((s) => s.id !== id);
    });
  };

  const handleDriveScan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!driveUrl.trim()) return;
    setScanningDrive(true);
    setScanJob(null);
    setError(null);
    setStatusMsg(null);
    try {
      const rawUrl = driveUrl.trim();
      const isOneDrive = /1drv\.ms|onedrive\.live\.com|sharepoint\.com/i.test(rawUrl);
      const res = isOneDrive
        ? await api.scanOneDriveFolder(rawUrl, undefined, true)
        : await api.scanGoogleFolder(rawUrl, undefined, usePublicApiKey, true);

      let finalPayload = res;
      if (res.async && typeof res.job_id === "string") {
        const finishedJob = await api.pollJobUntilDone(res.job_id, (j) => setScanJob(j));
        finalPayload = (finishedJob.metadata_json as Record<string, unknown>) || res;
      }

      const updated = await api.listAlbums();
      setAlbums(updated);
      if (typeof finalPayload.album_id === "string") {
        setSelectedAlbumId(finalPayload.album_id);
      }
      setStatusMsg(
        `Scanned "${finalPayload.album_name ?? (isOneDrive ? "OneDrive" : "Google Drive")}": ${finalPayload.ingested ?? 0} ingested, ${finalPayload.faces_detected ?? 0} faces detected.`
      );
      setDriveUrl("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Cloud folder scan failed");
    } finally {
      setScanningDrive(false);
      setScanJob(null);
    }
  };

  const runSelfieSearch = async () => {
    if (selfies.length === 0) {
      setError("Capture or upload at least 1 selfie first.");
      return;
    }
    setSearching(true);
    setError(null);
    setStatusMsg(null);
    try {
      const res = await api.searchSelfies(
        selfies.map((s) => s.file),
        minSimilarity,
        selectedAlbumId || undefined
      );
      setResults(res.results);
      setLastMode(res.mode);
      setSelectedPhotos(new Set());
      setStatusMsg(
        res.mode === "co_occurrence"
          ? `Found ${res.count} photo(s) where all ${res.selfie_count} people appear together.`
          : `Found ${res.count} matching photo(s).`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Selfie search failed");
    } finally {
      setSearching(false);
    }
  };

  const togglePhoto = (id: string) => {
    setSelectedPhotos((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSaveCollection = async () => {
    const targetIds =
      selectedPhotos.size > 0
        ? Array.from(selectedPhotos)
        : results.map((r) => r.photo_id);
    if (targetIds.length === 0) return;
    const name = window.prompt("Collection name:");
    if (!name?.trim()) return;
    try {
      const res = await api.createCollection(name.trim(), "", targetIds);
      setStatusMsg(`Saved collection "${res.name}" (${res.photo_count} photos).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save collection");
    }
  };

  const handleZip = async () => {
    const targetIds =
      selectedPhotos.size > 0
        ? Array.from(selectedPhotos)
        : results.map((r) => r.photo_id);
    if (targetIds.length === 0) return;
    try {
      const blob = await api.downloadZip(targetIds, "selfie_matches.zip");
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "selfie_matches.zip";
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "ZIP export failed");
    }
  };

  const handleDriveExport = async () => {
    const targetIds =
      selectedPhotos.size > 0
        ? Array.from(selectedPhotos)
        : results.map((r) => r.photo_id);
    if (targetIds.length === 0) return;

    const folderName = window.prompt(
      "Google Drive destination folder name:",
      `AI Photo Finder (${new Date().toISOString().slice(0, 10)})`
    );
    if (!folderName?.trim()) return;

    setExportingDrive(true);
    setError(null);
    setDriveShareUrl(null);
    try {
      const res = await api.exportToGoogleDrive(targetIds, folderName.trim(), true, "writer");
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

  const handleOneDriveExport = async () => {
    const targetIds =
      selectedPhotos.size > 0
        ? Array.from(selectedPhotos)
        : results.map((r) => r.photo_id);
    if (targetIds.length === 0) return;

    const folderName = window.prompt(
      "OneDrive destination folder name:",
      `AI Photo Finder (${new Date().toISOString().slice(0, 10)})`
    );
    if (!folderName?.trim()) return;

    setExportingDrive(true);
    setError(null);
    setDriveShareUrl(null);
    try {
      const res = await api.exportToOneDrive(targetIds, folderName.trim(), true, "edit");
      setDriveShareUrl(res.share_url);
      setStatusMsg(
        `Exported ${res.exported_count} photo(s) to OneDrive "${res.destination_folder_name}" with anonymous edit access.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "OneDrive export failed");
    } finally {
      setExportingDrive(false);
    }
  };

  const copyDriveUrl = async () => {
    if (!driveShareUrl) return;
    await navigator.clipboard.writeText(driveShareUrl);
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 2000);
  };

  return (
    <AppShell
      title="Selfie & Group Finder"
      subtitle="Scan a Google Drive folder, capture or upload 1–5 selfies, and find matching frames"
    >
      {error && (
        <div className="mb-4">
          <ErrorBanner message={error} />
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
            onClick={copyDriveUrl}
            className="inline-flex items-center gap-1.5 rounded-lg border border-blue-500/40 px-3 py-1.5 text-xs font-medium text-blue-300 hover:bg-blue-500/20"
          >
            {copiedUrl ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copiedUrl ? "Copied!" : "Copy Link"}
          </button>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2 mb-6">
        <Card className="p-5">
          <div className="flex items-center gap-2 font-semibold text-sm mb-3">
            <Cloud className="h-4 w-4 text-emerald-500" /> 1. Source Folder (Optional Quick Scan)
          </div>
          <form onSubmit={handleDriveScan} className="space-y-3">
            <div className="flex gap-2">
              <input
                type="text"
                value={driveUrl}
                onChange={(e) => setDriveUrl(e.target.value)}
                placeholder="Paste Google Drive or OneDrive folder URL..."
                className="flex-1 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2 text-sm"
              />
              <button
                type="submit"
                disabled={scanningDrive}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
              >
                {scanningDrive && <Loader2 className="h-4 w-4 animate-spin" />} Scan
              </button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-zinc-500">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={usePublicApiKey}
                  onChange={(e) => setUsePublicApiKey(e.target.checked)}
                  className="rounded border-zinc-400"
                />
                Use public Drive API key (skip OAuth)
              </label>
              <select
                value={selectedAlbumId}
                onChange={(e) => setSelectedAlbumId(e.target.value)}
                className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-2.5 py-1 text-xs"
              >
                <option value="">All Indexed Albums</option>
                {albums.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.photo_count})
                  </option>
                ))}
              </select>
            </div>
            {scanJob && (
              <div className="pt-1 space-y-1">
                <div className="flex justify-between text-xs text-zinc-400">
                  <span>Status: {scanJob.status}</span>
                  <span>
                    {scanJob.processed_items} / {scanJob.total_items || "?"}
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 transition-all"
                    style={{
                      width: `${
                        scanJob.total_items > 0
                          ? Math.round((scanJob.processed_items / scanJob.total_items) * 100)
                          : 15
                      }%`,
                    }}
                  />
                </div>
              </div>
            )}
          </form>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2 font-semibold text-sm">
              <Users className="h-4 w-4 text-blue-500" /> 2. Reference Selfies ({selfies.length}/5)
            </div>
            <Badge variant={selfies.length > 1 ? "success" : "default"}>
              {selfies.length > 1 ? "Co-occurrence (All Together)" : "Single Person Match"}
            </Badge>
          </div>

          <div className="flex flex-wrap gap-2 mb-4">
            <button
              type="button"
              onClick={() => (cameraOpen ? stopCamera() : startCamera())}
              disabled={selfies.length >= 5 && !cameraOpen}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 px-3 py-2 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-50"
            >
              {cameraOpen ? <VideoOff className="h-4 w-4" /> : <Camera className="h-4 w-4" />}
              {cameraOpen ? "Close Camera" : "Use Webcam"}
            </button>

            <label className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 px-3 py-2 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer sm:hidden">
              <Camera className="h-4 w-4" /> Mobile Camera
              <input
                type="file"
                accept="image/*"
                capture="user"
                onChange={handleFileUpload}
                disabled={selfies.length >= 5}
                className="hidden"
              />
            </label>

            <label className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 px-3 py-2 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer">
              <Upload className="h-4 w-4" /> Upload Selfies
              <input
                type="file"
                accept="image/*"
                multiple
                onChange={handleFileUpload}
                disabled={selfies.length >= 5}
                className="hidden"
              />
            </label>

            <div className="ml-auto flex items-center gap-2 text-xs">
              <span className="text-zinc-500">Min similarity: {Math.round(minSimilarity * 100)}%</span>
              <input
                type="range"
                min={0.25}
                max={0.75}
                step={0.05}
                value={minSimilarity}
                onChange={(e) => setMinSimilarity(parseFloat(e.target.value))}
                className="w-24"
              />
              <span className="text-[11px] text-zinc-400">(35–40% best for varied angles / AI refs)</span>
            </div>
          </div>

          {cameraOpen && (
            <div className="mb-4 rounded-xl overflow-hidden border border-zinc-700 bg-black">
              <video ref={videoRef} playsInline muted className="w-full max-h-64 object-cover" />
              <div className="flex items-center justify-between p-2.5 bg-zinc-900">
                <button
                  type="button"
                  onClick={toggleFacingMode}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 px-3 py-1.5 text-xs text-zinc-200 hover:bg-zinc-800"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Flip Camera
                </button>
                <button
                  type="button"
                  onClick={captureFromWebcam}
                  disabled={selfies.length >= 5}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
                >
                  <Camera className="h-3.5 w-3.5" /> Capture Selfie
                </button>
              </div>
            </div>
          )}

          {selfies.length > 0 && (
            <div className="grid grid-cols-5 gap-2 mb-4">
              {selfies.map((s, idx) => (
                <div key={s.id} className="relative aspect-square rounded-lg overflow-hidden border border-zinc-700">
                  <img src={s.previewUrl} alt={`Selfie ${idx + 1}`} className="h-full w-full object-cover" />
                  <button
                    type="button"
                    onClick={() => removeSelfie(s.id)}
                    aria-label="Remove selfie"
                    className="absolute top-1 right-1 rounded-full bg-black/70 p-0.5 text-white hover:bg-rose-600"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={runSelfieSearch}
            disabled={searching || selfies.length === 0}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-500 disabled:opacity-50"
          >
            {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
            {searching
              ? "Matching Faces..."
              : selfies.length > 1
              ? `Find Photos With All ${selfies.length} People`
              : "Find Matching Photos"}
          </button>

          {searching && (
            <div className="mt-3">
              <LoadingProgressBar
                label="Analyzing selfie & matching faces across your indexed photos..."
                hint="First search after server startup may take ~10–20s to warm up the AI model."
              />
            </div>
          )}
        </Card>
      </div>

      {exportingDrive && (
        <div className="mb-4">
          <LoadingProgressBar
            label="Exporting matched photos to cloud drive..."
            hint="Creating folder and uploading selected photos."
          />
        </div>
      )}

      {results.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="text-sm font-semibold">
            {results.length} Matched Photo{results.length === 1 ? "" : "s"}{" "}
            {lastMode === "co_occurrence" && "(Co-occurrence)"}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                setSelectedPhotos(
                  selectedPhotos.size === results.length
                    ? new Set()
                    : new Set(results.map((r) => r.photo_id))
                )
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 px-3 py-1.5 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              {selectedPhotos.size === results.length ? "Clear Selection" : "Select All"}
            </button>
            <button
              onClick={handleDriveExport}
              disabled={exportingDrive}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-500 disabled:opacity-40"
            >
              {exportingDrive ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Cloud className="h-3.5 w-3.5" />}
              Export to Drive ({selectedPhotos.size > 0 ? selectedPhotos.size : results.length})
            </button>
            <button
              onClick={handleOneDriveExport}
              disabled={exportingDrive}
              className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-sky-500 disabled:opacity-40"
            >
              {exportingDrive ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Cloud className="h-3.5 w-3.5" />}
              Export to OneDrive ({selectedPhotos.size > 0 ? selectedPhotos.size : results.length})
            </button>
            <button
              onClick={handleSaveCollection}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 px-3 py-1.5 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <Layers className="h-3.5 w-3.5" /> Save Collection ({selectedPhotos.size > 0 ? selectedPhotos.size : results.length})
            </button>
            <button
              onClick={handleZip}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-500"
            >
              <Download className="h-3.5 w-3.5" /> Download ZIP ({selectedPhotos.size > 0 ? selectedPhotos.size : results.length})
            </button>
          </div>
        </div>
      )}

      {results.length === 0 ? (
        <EmptyState
          title="No selfie matches yet"
          description="Capture or upload 1–5 selfies above and click Find Matching Photos."
        />
      ) : (
        <div className="grid gap-4 grid-cols-2 sm:grid-cols-3 md:grid-cols-4">
          {results.map((photo) => {
            const isSel = selectedPhotos.has(photo.photo_id);
            return (
              <Card
                key={photo.photo_id}
                className={`overflow-hidden cursor-pointer transition-all ${
                  isSel ? "ring-2 ring-blue-500" : ""
                }`}
              >
                <div onClick={() => togglePhoto(photo.photo_id)} className="relative aspect-square bg-zinc-900">
                  <img
                    src={thumbnailUrl(photo.photo_id)}
                    alt={photo.file_name}
                    className="h-full w-full object-cover"
                  />
                  <div className="absolute top-2 right-2 rounded-md bg-black/60 p-1 text-white">
                    {isSel ? <CheckSquare className="h-4 w-4 text-blue-400" /> : <Square className="h-4 w-4" />}
                  </div>
                </div>
                <div className="p-3 flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-medium">{photo.file_name}</span>
                  <Badge variant="success">{Math.round(photo.min_similarity * 100)}%</Badge>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </AppShell>
  );
}
