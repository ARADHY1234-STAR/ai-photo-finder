"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Camera, CheckCircle2, Search, Sparkles, Upload, X } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Lightbox, type LightboxPhoto } from "@/components/Lightbox";
import { PhotoTile } from "@/components/PhotoTile";
import { SelectionBar } from "@/components/SelectionBar";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  FileButton,
  InfoTooltip,
  LoadingProgressBar,
  RangeSlider,
  Skeleton,
  useToast,
} from "@/components/ui";
import { api } from "@/lib/api";
import { ease, spring } from "@/lib/motion";

const STRICTNESS_PRESETS = [
  { id: "strict", label: "Strict", value: 0.55 },
  { id: "balanced", label: "Balanced", value: 0.35 },
  { id: "loose", label: "Loose", value: 0.25 },
] as const;

const EXAMPLE_PROMPTS = [
  "wearing a black shirt at the beach",
  "birthday cake",
  "group photo outdoors",
];

export default function AISearchPage() {
  const { toast } = useToast();
  const reducedMotion = useReducedMotion();

  const [activeTab, setActiveTab] = useState<"selfie" | "describe">("selfie");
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

  const activePreset = STRICTNESS_PRESETS.find(
    (p) => Math.abs(p.value - minSimilarity) < 0.03
  )?.id;

  return (
    <AppShell
      eyebrow="AI Search"
      title="Find Photos with AI"
      subtitle="Search with a selfie or describe what’s in the photo"
      actions={
        <div className="inline-flex items-center gap-2">
          {statusMsg && !indexing && (
            <Badge variant="success" className="hidden sm:inline-flex">
              Ready
            </Badge>
          )}
          <Button
            variant="secondary"
            size="sm"
            loading={indexing}
            onClick={handleIndexVisual}
            icon={<Sparkles className="h-3.5 w-3.5 text-amber-500" />}
          >
            {indexing ? "Preparing..." : "Prepare photos for search"}
          </Button>
          <InfoTooltip text="Index Visual Embeddings (OpenCLIP)" />
        </div>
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
            label="Preparing photos for visual search..."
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

      {/* Unified Glass Card with Segmented Tab Control */}
      <Card variant="glass" className="p-5 sm:p-6 mb-8">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div
            role="tablist"
            aria-label="Search mode"
            className="inline-flex rounded-xl bg-zinc-200/75 dark:bg-zinc-900/90 p-1 border border-zinc-200 dark:border-white/10"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "selfie"}
              onClick={() => setActiveTab("selfie")}
              className={`relative inline-flex items-center gap-2 rounded-lg px-4 min-h-[40px] text-xs sm:text-sm font-medium transition-colors cursor-pointer z-10 ${
                activeTab === "selfie"
                  ? "text-white"
                  : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
              }`}
            >
              {activeTab === "selfie" && (
                <motion.span
                  layoutId="ai-search-tab-pill"
                  transition={spring}
                  className="absolute inset-0 -z-10 rounded-lg bg-gradient-to-b from-blue-500 to-indigo-600 shadow-sm"
                />
              )}
              <Upload className="h-3.5 w-3.5" />
              <span>Search with a selfie</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "describe"}
              onClick={() => setActiveTab("describe")}
              className={`relative inline-flex items-center gap-2 rounded-lg px-4 min-h-[40px] text-xs sm:text-sm font-medium transition-colors cursor-pointer z-10 ${
                activeTab === "describe"
                  ? "text-white"
                  : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
              }`}
            >
              {activeTab === "describe" && (
                <motion.span
                  layoutId="ai-search-tab-pill"
                  transition={spring}
                  className="absolute inset-0 -z-10 rounded-lg bg-gradient-to-b from-blue-500 to-indigo-600 shadow-sm"
                />
              )}
              <Sparkles className="h-3.5 w-3.5" />
              <span>Describe the photo</span>
            </button>
          </div>

          <InfoTooltip
            text={
              activeTab === "selfie"
                ? "Search by Reference Selfie — Extracts a 512-d ArcFace embedding and ranks matching photos via pgvector."
                : "Natural-Language Visual Search (CLIP) — Describe a scene, outfit, or setting to search across indexed photo embeddings."
            }
          />
        </div>

        <AnimatePresence mode="wait" initial={false}>
          {activeTab === "selfie" ? (
            <motion.div
              key="tab-selfie"
              role="tabpanel"
              initial={reducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
              transition={{ duration: 0.18, ease }}
              className="space-y-4"
            >
              <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400">
                Upload a clear photo of the person you&apos;re looking for, or snap one with your camera.
              </p>

              <div className="flex flex-wrap items-center gap-3">
                <FileButton
                  label="Upload Selfie"
                  accept="image/*"
                  onChange={handleSelfieUpload}
                  disabled={loading}
                  fileName={lastSelfieFile?.name ?? null}
                  onClear={() => setLastSelfieFile(null)}
                />
                <Button
                  variant="secondary"
                  size="md"
                  onClick={() => (cameraOpen ? stopCamera() : startCamera())}
                  disabled={loading}
                  icon={<Camera className="h-4 w-4 text-blue-500" />}
                >
                  {cameraOpen ? "Close Camera" : "Use Webcam"}
                </Button>
              </div>

              <div className="glass-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-semibold text-zinc-800 dark:text-zinc-200">
                    Match strictness
                  </span>
                  <InfoTooltip text="Min Similarity threshold for matching faces" />
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <div className="inline-flex rounded-xl bg-zinc-200/70 dark:bg-zinc-900 p-1 border border-zinc-200 dark:border-white/10">
                    {STRICTNESS_PRESETS.map((preset) => {
                      const active = activePreset === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => {
                            setMinSimilarity(preset.value);
                            if (lastSelfieFile) void runSelfieSearch(lastSelfieFile, preset.value);
                          }}
                          className={`relative rounded-lg px-3 min-h-[34px] text-xs font-medium transition-colors cursor-pointer z-10 ${
                            active
                              ? "text-white"
                              : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                          }`}
                        >
                          {active && (
                            <motion.span
                              layoutId="ai-strictness-pill"
                              transition={spring}
                              className="absolute inset-0 -z-10 rounded-lg bg-blue-600 shadow-sm"
                            />
                          )}
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>

                  <RangeSlider
                    min={0.25}
                    max={0.85}
                    step={0.05}
                    value={minSimilarity}
                    ariaLabel="Match strictness"
                    onChange={(next) => {
                      setMinSimilarity(next);
                      if (lastSelfieFile) void runSelfieSearch(lastSelfieFile, next);
                    }}
                    className="w-48"
                  />
                </div>
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="tab-describe"
              role="tabpanel"
              initial={reducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
              transition={{ duration: 0.18, ease }}
              className="space-y-4"
            >
              <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400">
                Describe a scene, outfit, or setting to search across your prepared photos.
              </p>

              <form onSubmit={handleNlSearch} className="flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1 flex items-center">
                  <Sparkles
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3.5 h-4 w-4 text-amber-500"
                  />
                  <input
                    type="text"
                    value={nlQuery}
                    onChange={(e) => setNlQuery(e.target.value)}
                    placeholder='Try "birthday cake", "group photo outdoors"...'
                    className="w-full min-h-[48px] rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white/85 dark:bg-zinc-950/85 pl-10 pr-4 text-sm focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  loading={loading}
                  disabled={!nlQuery.trim()}
                  icon={<Search className="h-4 w-4" />}
                >
                  Search
                </Button>
              </form>

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-zinc-500 dark:text-zinc-400">Try:</span>
                {EXAMPLE_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => setNlQuery(prompt)}
                    className="glass-card rounded-full px-3 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-white/90 dark:hover:bg-white/10 transition-colors cursor-pointer"
                  >
                    &ldquo;{prompt}&rdquo;
                  </button>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </Card>

      {/* Webcam Modal (matches Selfie page) */}
      <AnimatePresence>
        {cameraOpen && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Webcam selfie capture"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 12 }}
              transition={spring}
              className="w-full max-w-lg rounded-3xl border border-white/15 bg-zinc-950 overflow-hidden shadow-2xl"
            >
              <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
                <div className="flex items-center gap-2 text-sm font-semibold text-white">
                  <Camera className="h-4 w-4 text-blue-400" />
                  <span>Position your face inside the oval</span>
                </div>
                <button
                  type="button"
                  onClick={stopCamera}
                  aria-label="Close camera"
                  className="flex h-10 w-10 items-center justify-center rounded-xl text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="relative aspect-[4/3] bg-black overflow-hidden">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="h-full w-full object-cover -scale-x-100"
                />
                <svg
                  viewBox="0 0 400 300"
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 h-full w-full"
                >
                  <defs>
                    <mask id="ai-face-oval-mask">
                      <rect width="400" height="300" fill="white" />
                      <ellipse cx="200" cy="145" rx="76" ry="98" fill="black" />
                    </mask>
                  </defs>
                  <rect
                    width="400"
                    height="300"
                    fill="rgba(9, 9, 11, 0.45)"
                    mask="url(#ai-face-oval-mask)"
                  />
                  <ellipse
                    cx="200"
                    cy="145"
                    rx="76"
                    ry="98"
                    fill="none"
                    stroke="rgba(59, 130, 246, 0.85)"
                    strokeWidth="2.5"
                    strokeDasharray="8 6"
                  />
                </svg>
              </div>

              <div className="flex items-center justify-end gap-2 p-4 bg-zinc-900/90 border-t border-white/10">
                <Button variant="ghost" size="sm" onClick={stopCamera}>
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  size="md"
                  onClick={captureAndSearch}
                  disabled={loading}
                  icon={<Camera className="h-4 w-4" />}
                >
                  Capture &amp; Search
                </Button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {loading && (
        <div className="mb-8 grid gap-4 grid-cols-2 sm:grid-cols-3 md:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="glass-card rounded-2xl overflow-hidden">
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
              Description Matches ({nlResults.length})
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
            title="Ready when you are"
            description="Upload a selfie or describe a moment above to find matching photos."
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
