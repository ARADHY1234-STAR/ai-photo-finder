"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Camera, CheckCircle2, Sparkles, Upload, X } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Lightbox, type LightboxPhoto } from "@/components/Lightbox";
import { PhotoTile } from "@/components/PhotoTile";
import { SelectionBar } from "@/components/SelectionBar";
import {
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  LoadingProgressBar,
  Skeleton,
  useToast,
} from "@/components/ui";
import { api } from "@/lib/api";

export default function AISearchPage() {
  const { toast } = useToast();

  const [nlQuery, setNlQuery] = useState("");
  const [nlResults, setNlResults] = useState<
    Array<{ photo_id: string; file_name: string; quality_score: number | null; similarity: number }>
  >([]);
  const [selfieMatches, setSelfieMatches] = useState<
    Array<{
      face_id: string;
      photo_id: string;
      file_name: string;
      person_name: string | null;
      similarity: number;
    }>
  >([]);
  const [loading, setLoading] = useState(false);
  const [indexing, setIndexing] = useState(false);
  const [minSimilarity, setMinSimilarity] = useState(0.35);
  const [lastSelfieFile, setLastSelfieFile] = useState<File | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [lightboxGroup, setLightboxGroup] = useState<"nl" | "selfie" | null>(null);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [exportingDrive, setExportingDrive] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  };

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const startCamera = async () => {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Camera access is not supported in this browser.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user" },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      }, 50);
    } catch (err) {
      setError(
        err instanceof Error
          ? `Could not access camera: ${err.message}`
          : "Could not access camera"
      );
    }
  };

  const captureAndSearch = async () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0) return;

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.92)
    );
    stopCamera();
    if (!blob) {
      setError("Failed to capture image from camera.");
      return;
    }
    const file = new File([blob], "live_selfie.jpg", { type: "image/jpeg" });
    setLastSelfieFile(file);
    await runSelfieSearch(file, minSimilarity);
  };

  const runSelfieSearch = async (file: File, threshold: number) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.searchSelfie(file, threshold);
      setSelfieMatches(res.matches);
      setSelectedIds(new Set());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Selfie search failed");
    } finally {
      setLoading(false);
    }
  };

  const handleSelfieUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLastSelfieFile(file);
    await runSelfieSearch(file, minSimilarity);
  };

  const handleIndexVisual = async () => {
    setIndexing(true);
    setError(null);
    try {
      const res = await api.indexAiVisual();
      const msg = `Indexed ${res.indexed} photos for CLIP visual search (${res.failed} failed).`;
      setStatusMsg(msg);
      toast({ title: "Visual indexing complete", description: msg, variant: "success" });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Visual indexing failed";
      setError(msg);
      toast({ title: "Indexing failed", description: msg, variant: "error" });
    } finally {
      setIndexing(false);
    }
  };

  const handleNlSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nlQuery.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.searchAi(nlQuery.trim(), 0.15);
      setNlResults(res.results);
      setSelectedIds(new Set());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Natural-language search failed");
    } finally {
      setLoading(false);
    }
  };

  const toggleSelect = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const allDisplayedIds = useMemo(() => {
    const ids = new Set<string>();
    nlResults.forEach((r) => ids.add(r.photo_id));
    selfieMatches.forEach((m) => ids.add(m.photo_id));
    return Array.from(ids);
  }, [nlResults, selfieMatches]);

  const handleZip = async () => {
    if (selectedIds.size === 0) return;
    setDownloadingZip(true);
    try {
      const blob = await api.downloadZip(Array.from(selectedIds), "ai_search_matches.zip");
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "ai_search_matches.zip";
      a.click();
      URL.revokeObjectURL(url);
      toast({
        title: "ZIP ready",
        description: `Downloaded ${selectedIds.size} photo(s).`,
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
    if (selectedIds.size === 0) return;
    const folderName = window.prompt(
      "Google Drive destination folder name:",
      `AI Photo Finder (${new Date().toISOString().slice(0, 10)})`
    );
    if (!folderName?.trim()) return;
    setExportingDrive(true);
    setError(null);
    try {
      const res = await api.exportToGoogleDrive(
        Array.from(selectedIds),
        folderName.trim(),
        true,
        "writer"
      );
      const msg = `Exported ${res.exported_count} photo(s) to "${res.destination_folder_name}".`;
      setStatusMsg(msg);
      toast({ title: "Exported to Google Drive", description: msg, variant: "success" });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Google Drive export failed";
      setError(msg);
      toast({ title: "Export failed", description: msg, variant: "error" });
    } finally {
      setExportingDrive(false);
    }
  };

  const handleSaveCollection = async () => {
    if (selectedIds.size === 0) return;
    const name = window.prompt("Collection name:");
    if (!name?.trim()) return;
    try {
      const res = await api.createCollection(name.trim(), "", Array.from(selectedIds));
      const msg = `Saved collection "${res.name}" (${res.photo_count} photos).`;
      setStatusMsg(msg);
      toast({ title: "Collection saved", description: msg, variant: "success" });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to save collection";
      setError(msg);
      toast({ title: "Save failed", description: msg, variant: "error" });
    }
  };

  const nlLightboxPhotos: LightboxPhoto[] = useMemo(
    () =>
      nlResults.map((r) => ({
        id: r.photo_id,
        fileName: r.file_name,
        confidence: r.similarity,
        confidenceLabel: `${Math.round(r.similarity * 100)}% visual match`,
        layoutId: `nl-tile-${r.photo_id}`,
      })),
    [nlResults]
  );

  const selfieLightboxPhotos: LightboxPhoto[] = useMemo(
    () =>
      selfieMatches.map((m) => ({
        id: m.photo_id,
        fileName: m.file_name,
        confidence: m.similarity,
        confidenceLabel: `${Math.round(m.similarity * 100)}% match`,
        subtitle: m.person_name || "Unassigned",
        layoutId: `selfie-ai-tile-${m.face_id}`,
      })),
    [selfieMatches]
  );

  const activeLightboxPhotos =
    lightboxGroup === "nl"
      ? nlLightboxPhotos
      : lightboxGroup === "selfie"
      ? selfieLightboxPhotos
      : [];

  return (
    <AppShell
      title="AI Visual & Selfie Search"
      subtitle="Find photos by reference selfie similarity or natural-language CLIP queries"
      actions={
        <Button
          variant="secondary"
          size="sm"
          loading={indexing}
          onClick={handleIndexVisual}
          icon={<Sparkles className="h-3.5 w-3.5 text-amber-500" />}
        >
          {indexing ? "Indexing..." : "Index Visual Embeddings"}
        </Button>
      }
    >
      {error && (
        <div className="mb-4">
          <ErrorBanner message={error} onDismiss={() => setError(null)} />
        </div>
      )}
      {indexing && (
        <div className="mb-4">
          <LoadingProgressBar
            label="Indexing photos with OpenCLIP for natural-language search..."
            hint="Processing unindexed photos on the server."
          />
        </div>
      )}
      {loading && (
        <div className="mb-4">
          <LoadingProgressBar label="Searching photos..." />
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

      <div className="grid gap-6 lg:grid-cols-2 mb-8">
        <Card variant="glass" className="p-6">
          <h2 className="font-semibold flex items-center gap-2 mb-2 text-sm sm:text-base">
            <Upload className="h-4 w-4 text-blue-500" /> Search by Reference Selfie
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mb-4">
            Upload a selfie to extract its 512-d ArcFace embedding and rank matching photos via pgvector.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <input
              type="file"
              accept="image/*"
              onChange={handleSelfieUpload}
              disabled={loading}
              className="block flex-1 min-w-[200px] text-sm text-zinc-500 dark:text-zinc-400 file:mr-3 file:rounded-xl file:border-0 file:bg-blue-600 file:px-4 file:py-2 file:text-xs file:font-semibold file:text-white hover:file:bg-blue-500 file:cursor-pointer"
            />
            {!cameraOpen ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={startCamera}
                disabled={loading}
                icon={<Camera className="h-4 w-4 text-blue-500" />}
              >
                Use Live Camera
              </Button>
            ) : (
              <Button
                variant="danger"
                size="sm"
                onClick={stopCamera}
                icon={<X className="h-4 w-4" />}
              >
                Close Camera
              </Button>
            )}
          </div>

          {cameraOpen && (
            <div className="mt-4 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-black p-3">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="w-full max-h-64 rounded-xl object-cover -scale-x-100"
              />
              <div className="mt-3 flex justify-end">
                <Button
                  variant="primary"
                  size="sm"
                  onClick={captureAndSearch}
                  disabled={loading}
                  icon={<Camera className="h-4 w-4" />}
                >
                  Capture &amp; Search
                </Button>
              </div>
            </div>
          )}

          <div className="mt-4 flex items-center justify-between gap-3 text-xs text-zinc-500 dark:text-zinc-400">
            <span className="tabular-nums">
              Min Similarity: {Math.round(minSimilarity * 100)}%
            </span>
            <input
              type="range"
              min={0.3}
              max={0.85}
              step={0.05}
              value={minSimilarity}
              onChange={(e) => {
                const next = parseFloat(e.target.value);
                setMinSimilarity(next);
                if (lastSelfieFile) void runSelfieSearch(lastSelfieFile, next);
              }}
              className="w-40 accent-blue-600 cursor-pointer"
            />
          </div>
        </Card>

        <Card variant="glass" className="p-6 flex flex-col justify-between">
          <div>
            <h2 className="font-semibold flex items-center gap-2 mb-2 text-sm sm:text-base">
              <Sparkles className="h-4 w-4 text-amber-500" /> Natural-Language Visual Search (CLIP)
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mb-4">
              Describe a scene, outfit, or setting to search across indexed photo embeddings.
            </p>
          </div>
          <form onSubmit={handleNlSearch} className="flex gap-2">
            <input
              type="text"
              value={nlQuery}
              onChange={(e) => setNlQuery(e.target.value)}
              placeholder='e.g. "wearing a black shirt at the beach"'
              className="flex-1 min-h-[44px] rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white/80 dark:bg-zinc-950/80 px-3.5 text-sm focus:border-amber-500 focus:outline-none"
            />
            <Button
              type="submit"
              disabled={loading || !nlQuery.trim()}
              className="bg-amber-600 hover:bg-amber-500 text-white shadow-sm shadow-amber-600/20"
            >
              Search
            </Button>
          </form>
        </Card>
      </div>

      {loading && (
        <div className="mb-8 grid gap-4 grid-cols-2 sm:grid-cols-3 md:grid-cols-4">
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
      )}

      {!loading && nlResults.length > 0 && (
        <div className="mb-8">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold tabular-nums">
              Visual Search Matches ({nlResults.length})
            </h3>
          </div>
          <div className="grid gap-4 grid-cols-2 sm:grid-cols-3 md:grid-cols-4">
            {nlResults.map((r, idx) => (
              <PhotoTile
                key={r.photo_id}
                id={r.photo_id}
                fileName={r.file_name}
                confidence={r.similarity}
                layoutId={`nl-tile-${r.photo_id}`}
                selected={selectedIds.has(r.photo_id)}
                onToggleSelect={toggleSelect}
                onOpenLightbox={() => {
                  setLightboxGroup("nl");
                  setLightboxIndex(idx);
                }}
              />
            ))}
          </div>
        </div>
      )}

      {!loading && selfieMatches.length > 0 ? (
        <div>
          <h3 className="text-sm font-semibold mb-3 tabular-nums">
            Selfie Matches ({selfieMatches.length})
          </h3>
          <div className="grid gap-4 grid-cols-2 sm:grid-cols-3 md:grid-cols-4">
            {selfieMatches.map((m, idx) => (
              <PhotoTile
                key={m.face_id}
                id={m.photo_id}
                fileName={m.file_name}
                confidence={m.similarity}
                subtitle={m.person_name || "Unassigned"}
                layoutId={`selfie-ai-tile-${m.face_id}`}
                selected={selectedIds.has(m.photo_id)}
                onToggleSelect={toggleSelect}
                onOpenLightbox={() => {
                  setLightboxGroup("selfie");
                  setLightboxIndex(idx);
                }}
              />
            ))}
          </div>
        </div>
      ) : (
        !loading &&
        nlResults.length === 0 && (
          <EmptyState
            illustration="/assets/empty/empty-no-folder.webp"
            title="Search by selfie or natural language"
            description="Upload a selfie or index visual embeddings and search with any descriptive phrase."
          />
        )
      )}

      <SelectionBar
        selectedCount={selectedIds.size}
        totalCount={allDisplayedIds.length}
        onClear={() => setSelectedIds(new Set())}
        onSelectAll={() => setSelectedIds(new Set(allDisplayedIds))}
        onExportDrive={handleDriveExport}
        onSaveCollection={handleSaveCollection}
        onDownloadZip={handleZip}
        exporting={exportingDrive}
        downloadingZip={downloadingZip}
      />

      <Lightbox
        photos={activeLightboxPhotos}
        activeIndex={lightboxIndex}
        onClose={() => setLightboxIndex(null)}
        onNavigate={setLightboxIndex}
        selectedIds={selectedIds}
        onToggleSelect={toggleSelect}
      />
    </AppShell>
  );
}
