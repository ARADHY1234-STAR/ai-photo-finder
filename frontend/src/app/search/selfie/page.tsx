"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowUpDown,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardPaste,
  Cloud,
  Copy,
  Download,
  ExternalLink,
  FolderOpen,
  HardDrive,
  Layers,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Upload,
  Users,
  X,
} from "lucide-react";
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
  Illustration,
  LoadingProgressBar,
  Skeleton,
  useToast,
} from "@/components/ui";
import { AlbumItem, JobItem, api } from "@/lib/api";
import { ease, spring } from "@/lib/motion";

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

type StepNumber = 1 | 2 | 3;
type SortMode = "similarity" | "name" | "quality";

const BEST_MATCH_THRESHOLD = 0.55;

const SIMILARITY_PRESETS = [
  { id: "strict", label: "Strict", value: 0.55, hint: "High precision" },
  { id: "balanced", label: "Balanced", value: 0.35, hint: "Best for varied angles" },
  { id: "loose", label: "Loose", value: 0.25, hint: "Cast wider net" },
] as const;

function detectProvider(url: string): "onedrive" | "gdrive" | "unknown" {
  const trimmed = url.trim();
  if (!trimmed) return "unknown";
  if (/1drv\.ms|onedrive\.live\.com|sharepoint\.com/i.test(trimmed)) return "onedrive";
  if (/drive\.google\.com|docs\.google\.com/i.test(trimmed)) return "gdrive";
  return "unknown";
}

function formatEta(startedAtMs: number | null, processed: number, total: number): string | null {
  if (!startedAtMs || processed <= 0 || total <= processed) return null;
  const elapsedSec = (Date.now() - startedAtMs) / 1000;
  if (elapsedSec < 1.5) return null;
  const rate = processed / elapsedSec;
  if (rate <= 0) return null;
  const remainingSec = Math.max(1, Math.round((total - processed) / rate));
  if (remainingSec < 60) return `~${remainingSec}s left`;
  const mins = Math.floor(remainingSec / 60);
  const secs = remainingSec % 60;
  return `~${mins}m ${secs}s left`;
}

export default function SelfieFinderPage() {
  const { toast } = useToast();

  const [albums, setAlbums] = useState<AlbumItem[]>([]);
  const [selectedAlbumId, setSelectedAlbumId] = useState<string>("");
  const [driveUrl, setDriveUrl] = useState("");
  const [usePublicApiKey, setUsePublicApiKey] = useState(false);
  const [scanningDrive, setScanningDrive] = useState(false);
  const [scanJob, setScanJob] = useState<JobItem | null>(null);
  const [scanStartedAt, setScanStartedAt] = useState<number | null>(null);
  const [scanSuccessMsg, setScanSuccessMsg] = useState<string | null>(null);

  const [selfies, setSelfies] = useState<SelfieItem[]>([]);
  const [minSimilarity, setMinSimilarity] = useState(0.35);
  const [fineTuneOpen, setFineTuneOpen] = useState(false);
  const [isDraggingOver, setIsDraggingOver] = useState(false);

  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<MatchedPhoto[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [selectedPhotos, setSelectedPhotos] = useState<Set<string>>(new Set());
  const [lastMode, setLastMode] = useState<"single" | "co_occurrence" | null>(null);
  const [sortMode, setSortMode] = useState<SortMode>("similarity");
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const [cameraOpen, setCameraOpen] = useState(false);
  const [facingMode, setFacingMode] = useState<"user" | "environment">("user");
  const [countdown, setCountdown] = useState<number | null>(null);
  const [shutterFlash, setShutterFlash] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const countdownTimerRef = useRef<number | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [exportingDrive, setExportingDrive] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [driveShareUrl, setDriveShareUrl] = useState<string | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const [activeStep, setActiveStep] = useState<StepNumber>(1);
  const hasMountedRef = useRef(false);
  const step1Ref = useRef<HTMLDivElement | null>(null);
  const step2Ref = useRef<HTMLDivElement | null>(null);
  const step3Ref = useRef<HTMLDivElement | null>(null);

  const [driveBrowserOpen, setDriveBrowserOpen] = useState(false);
  const [driveFolders, setDriveFolders] = useState<{ id: string; name: string }[]>([]);
  const [driveBreadcrumbs, setDriveBreadcrumbs] = useState<{ id: string; name: string }[]>([
    { id: "root", name: "My Drive" },
  ]);
  const [loadingDriveFolders, setLoadingDriveFolders] = useState(false);
  const [driveBrowserNeedsAuth, setDriveBrowserNeedsAuth] = useState(false);

  const loadDriveFolder = useCallback(async (folderId: string, folderName?: string, resetTrail = false) => {
    setLoadingDriveFolders(true);
    setDriveBrowserNeedsAuth(false);
    try {
      const res = await api.listGoogleFolders(folderId);
      setDriveFolders(res.folders);
      if (resetTrail) {
        setDriveBreadcrumbs([{ id: "root", name: "My Drive" }]);
      } else if (folderName) {
        setDriveBreadcrumbs((prev) => {
          const existingIdx = prev.findIndex((b) => b.id === folderId);
          if (existingIdx >= 0) return prev.slice(0, existingIdx + 1);
          return [...prev, { id: folderId, name: folderName }];
        });
      }
    } catch {
      setDriveBrowserNeedsAuth(true);
      setDriveFolders([]);
    } finally {
      setLoadingDriveFolders(false);
    }
  }, []);

  const stopCamera = useCallback(() => {
    if (countdownTimerRef.current !== null) {
      window.clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
    setCountdown(null);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  }, []);

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      const params = new URLSearchParams(window.location.search);
      const driveParam = params.get("drive");
      const publicParam = params.get("public");
      if (driveParam) {
        setDriveUrl(driveParam);
      }
      if (publicParam === "1" || publicParam === "true") {
        setUsePublicApiKey(true);
      }
    });

    api
      .listAlbums()
      .then((list) => {
        setAlbums(list);
      })
      .catch(() => {});
    return () => {
      window.cancelAnimationFrame(raf);
      stopCamera();
    };
  }, [stopCamera]);

  // Scroll active step into view on user-driven step change
  useEffect(() => {
    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      return;
    }
    const targetRef =
      activeStep === 1 ? step1Ref : activeStep === 2 ? step2Ref : step3Ref;
    targetRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [activeStep]);

  const addSelfieFiles = useCallback(
    (incoming: File[]) => {
      const imageFiles = incoming.filter((f) => f.type.startsWith("image/"));
      if (imageFiles.length === 0) return;
      setError(null);
      setSelfies((prev) => {
        const remaining = 5 - prev.length;
        if (remaining <= 0) {
          setError("Maximum of 5 reference selfies reached.");
          return prev;
        }
        if (imageFiles.length > remaining) {
          setError(
            `You can add up to 5 reference selfies (only ${remaining} slot(s) left).`
          );
        }
        const toAdd = imageFiles.slice(0, remaining).map((file) => ({
          id: `${Date.now()}-${Math.random()}`,
          file,
          previewUrl: URL.createObjectURL(file),
        }));
        return [...prev, ...toAdd];
      });
    },
    []
  );

  // Ctrl+V paste image support in Step 2
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }
      const items = Array.from(e.clipboardData?.items || []);
      const files = items
        .filter((it) => it.kind === "file" && it.type.startsWith("image/"))
        .map((it) => it.getAsFile())
        .filter((f): f is File => Boolean(f));
      if (files.length > 0) {
        e.preventDefault();
        addSelfieFiles(files);
        toast({ title: `Added ${files.length} pasted selfie(s)`, variant: "info" });
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [addSelfieFiles, toast]);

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
      void startCamera(next);
    }
  };

  const captureFromWebcam = useCallback(() => {
    if (!videoRef.current || selfies.length >= 5) return;
    const video = videoRef.current;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    setShutterFlash(true);
    window.setTimeout(() => setShutterFlash(false), 220);

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], `webcam_selfie_${Date.now()}.jpg`, {
          type: "image/jpeg",
        });
        const previewUrl = URL.createObjectURL(blob);
        setSelfies((prev) =>
          prev.length >= 5
            ? prev
            : [...prev, { id: `${Date.now()}-${Math.random()}`, file, previewUrl }]
        );
      },
      "image/jpeg",
      0.92
    );
  }, [selfies.length]);

  const startCountdownCapture = () => {
    if (countdown !== null || selfies.length >= 5) return;
    setCountdown(3);
    let current = 3;
    countdownTimerRef.current = window.setInterval(() => {
      current -= 1;
      if (current <= 0) {
        if (countdownTimerRef.current !== null) {
          window.clearInterval(countdownTimerRef.current);
          countdownTimerRef.current = null;
        }
        setCountdown(null);
        captureFromWebcam();
      } else {
        setCountdown(current);
      }
    }, 1000);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const incoming = Array.from(e.target.files || []);
    if (incoming.length === 0) return;
    addSelfieFiles(incoming);
    e.target.value = "";
  };

  const removeSelfie = (id: string) => {
    setSelfies((prev) => {
      const target = prev.find((s) => s.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((s) => s.id !== id);
    });
  };

  const handlePasteUrl = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setDriveUrl(text.trim());
        setError(null);
      }
    } catch {
      toast({
        title: "Clipboard access denied",
        description: "Paste the folder URL directly into the input field.",
        variant: "error",
      });
    }
  };

  const handleDriveScan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!driveUrl.trim()) return;
    setScanningDrive(true);
    setScanJob(null);
    setScanStartedAt(Date.now());
    setScanSuccessMsg(null);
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
      const msg = `Scanned "${finalPayload.album_name ?? (isOneDrive ? "OneDrive" : "Google Drive")}": ${finalPayload.ingested ?? 0} ingested, ${finalPayload.faces_detected ?? 0} faces detected.`;
      setStatusMsg(msg);
      setScanSuccessMsg(msg);
      toast({ title: "Folder indexed", description: msg, variant: "success" });
      setDriveUrl("");
      window.setTimeout(() => {
        setActiveStep(2);
      }, 650);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Cloud folder scan failed";
      setError(msg);
      toast({ title: "Scan failed", description: msg, variant: "error" });
    } finally {
      setScanningDrive(false);
      setScanJob(null);
      setScanStartedAt(null);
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
    setActiveStep(3);
    try {
      const res = await api.searchSelfies(
        selfies.map((s) => s.file),
        minSimilarity,
        selectedAlbumId || undefined
      );
      setResults(res.results);
      setHasSearched(true);
      setLastMode(res.mode);
      setSelectedPhotos(new Set());
      const msg =
        res.mode === "co_occurrence"
          ? `Found ${res.count} photo(s) where all ${res.selfie_count} people appear together.`
          : `Found ${res.count} matching photo(s).`;
      setStatusMsg(msg);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Selfie search failed";
      setError(msg);
      toast({ title: "Search failed", description: msg, variant: "error" });
    } finally {
      setSearching(false);
    }
  };

  const togglePhoto = useCallback((id: string) => {
    setSelectedPhotos((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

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
    const targetIds =
      selectedPhotos.size > 0
        ? Array.from(selectedPhotos)
        : results.map((r) => r.photo_id);
    if (targetIds.length === 0) return;
    setDownloadingZip(true);
    try {
      const blob = await api.downloadZip(targetIds, "selfie_matches.zip");
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "selfie_matches.zip";
      a.click();
      URL.revokeObjectURL(url);
      toast({
        title: "ZIP ready",
        description: `Downloaded ${targetIds.length} photo(s).`,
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
      const res = await api.exportToGoogleDrive(
        targetIds,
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
      const msg = `Exported ${res.exported_count} photo(s) to OneDrive "${res.destination_folder_name}" with anonymous edit access.`;
      setStatusMsg(msg);
      toast({ title: "Exported to OneDrive", description: msg, variant: "success" });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "OneDrive export failed";
      setError(msg);
      toast({ title: "OneDrive export failed", description: msg, variant: "error" });
    } finally {
      setExportingDrive(false);
    }
  };

  const copyDriveUrl = async () => {
    if (!driveShareUrl) return;
    await navigator.clipboard.writeText(driveShareUrl);
    setCopiedUrl(true);
    toast({ title: "Share link copied", variant: "success" });
    setTimeout(() => setCopiedUrl(false), 2000);
  };

  const sortedResults = useMemo(() => {
    const copy = [...results];
    if (sortMode === "name") {
      copy.sort((a, b) => a.file_name.localeCompare(b.file_name));
    } else if (sortMode === "quality") {
      copy.sort((a, b) => (b.quality_score ?? 0) - (a.quality_score ?? 0));
    } else {
      copy.sort((a, b) => b.min_similarity - a.min_similarity);
    }
    return copy;
  }, [results, sortMode]);

  const bestMatches = useMemo(
    () => sortedResults.filter((r) => r.min_similarity >= BEST_MATCH_THRESHOLD),
    [sortedResults]
  );
  const possibleMatches = useMemo(
    () => sortedResults.filter((r) => r.min_similarity < BEST_MATCH_THRESHOLD),
    [sortedResults]
  );

  const lightboxPhotos: LightboxPhoto[] = useMemo(
    () =>
      sortedResults.map((r) => ({
        id: r.photo_id,
        fileName: r.file_name,
        confidence: r.min_similarity,
        confidenceLabel: `${Math.round(r.min_similarity * 100)}% match`,
        subtitle:
          r.quality_score != null
            ? `Quality score ${Math.round(r.quality_score)}%`
            : undefined,
      })),
    [sortedResults]
  );

  const photoIndexById = useMemo(() => {
    const map = new Map<string, number>();
    sortedResults.forEach((r, idx) => map.set(r.photo_id, idx));
    return map;
  }, [sortedResults]);

  const selectedAlbum = albums.find((a) => a.id === selectedAlbumId);
  const provider = detectProvider(driveUrl);
  const scanEta = scanJob
    ? formatEta(scanStartedAt, scanJob.processed_items, scanJob.total_items)
    : null;

  const step1Done = activeStep > 1;
  const step2Done = activeStep > 2 && selfies.length > 0;
  const progressPct = activeStep === 1 ? 0 : activeStep === 2 ? 50 : 100;

  const stepsMeta = [
    {
      num: 1 as StepNumber,
      title: "Folder",
      subtitle: selectedAlbum
        ? `${selectedAlbum.name} (${selectedAlbum.photo_count})`
        : albums.length > 0
        ? `All ${albums.length} album(s)`
        : "Scan cloud link",
      icon: "/assets/steps/step-folder.webp",
      fallback: <FolderOpen className="h-4 w-4" />,
    },
    {
      num: 2 as StepNumber,
      title: "Selfie",
      subtitle:
        selfies.length > 0
          ? `${selfies.length}/5 ${selfies.length > 1 ? "group" : "selfie"}`
          : "1–5 references",
      icon: "/assets/steps/step-selfie.webp",
      fallback: <Camera className="h-4 w-4" />,
    },
    {
      num: 3 as StepNumber,
      title: "Matches",
      subtitle:
        results.length > 0 ? `${results.length} found` : "View & export",
      icon: "/assets/steps/step-results.webp",
      fallback: <Users className="h-4 w-4" />,
    },
  ];

  const activePreset = SIMILARITY_PRESETS.find(
    (p) => Math.abs(p.value - minSimilarity) < 0.03
  )?.id;

  return (
    <AppShell
      title="Selfie & Group Finder"
      subtitle="Scan a cloud folder, add 1–5 selfies, and review matched frames"
    >
      {/* 3-node guided stepper */}
      <div className="mb-6 rounded-2xl border border-zinc-200/80 dark:border-white/10 bg-white/70 dark:bg-zinc-900/50 backdrop-blur-xl p-4 sm:p-5">
        <div className="relative">
          <div
            aria-hidden="true"
            className="absolute top-5 left-10 right-10 h-0.5 bg-zinc-200 dark:bg-zinc-800"
          >
            <motion.div
              className="h-full bg-gradient-to-r from-blue-600 to-emerald-500"
              initial={false}
              animate={{ width: `${progressPct}%` }}
              transition={{ duration: 0.4, ease }}
            />
          </div>

          <div className="relative grid grid-cols-3 gap-2">
            {stepsMeta.map((s) => {
              const isActive = activeStep === s.num;
              const isDone =
                (s.num === 1 && step1Done) ||
                (s.num === 2 && step2Done) ||
                (s.num === 3 && hasSearched && results.length > 0 && activeStep === 3);
              const clickable =
                s.num <= activeStep ||
                s.num === 2 ||
                (s.num === 3 && (results.length > 0 || hasSearched));

              return (
                <button
                  key={s.num}
                  type="button"
                  disabled={!clickable}
                  onClick={() => clickable && setActiveStep(s.num)}
                  className={`group flex flex-col items-center text-center rounded-xl p-1.5 transition-opacity ${
                    clickable ? "cursor-pointer" : "cursor-default opacity-60"
                  }`}
                >
                  <div
                    className={`relative flex h-10 w-10 items-center justify-center rounded-xl border transition-all duration-200 overflow-hidden ${
                      isActive
                        ? "border-blue-500 ring-2 ring-blue-500/30 shadow-sm shadow-blue-600/20 scale-105 bg-zinc-950"
                        : isDone
                        ? "border-emerald-500/60 bg-emerald-500/15 text-emerald-500"
                        : "border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-900"
                    }`}
                  >
                    {isDone && !isActive ? (
                      <Check className="h-4 w-4 text-emerald-500 stroke-[2.5]" />
                    ) : (
                      <Illustration
                        src={s.icon}
                        alt={s.title}
                        width={40}
                        height={40}
                        className="h-full w-full"
                        imgClassName="object-cover"
                        fallbackIcon={s.fallback}
                      />
                    )}
                  </div>
                  <span
                    className={`mt-2 text-xs font-semibold ${
                      isActive
                        ? "text-blue-600 dark:text-blue-400"
                        : "text-zinc-700 dark:text-zinc-200"
                    }`}
                  >
                    {s.num}. {s.title}
                  </span>
                  <span className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate max-w-full">
                    {s.subtitle}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {error && (
        <div className="mb-4">
          <ErrorBanner message={error} onDismiss={() => setError(null)} />
        </div>
      )}

      {statusMsg && !error && (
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
            onClick={copyDriveUrl}
            icon={
              copiedUrl ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />
            }
          >
            {copiedUrl ? "Copied!" : "Copy Link"}
          </Button>
        </div>
      )}

      <div className="space-y-6">
        <div className="grid gap-6 lg:grid-cols-2 items-start">
          {/* STEP 1: FOLDER */}
          <div ref={step1Ref}>
            <Card variant="glass" className="overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                <div className="flex items-center gap-3 min-w-0">
                  <Illustration
                    src="/assets/steps/step-folder.webp"
                    alt="Source folder"
                    width={44}
                    height={44}
                    className="h-10 w-10 rounded-xl overflow-hidden bg-gradient-to-br from-zinc-900 to-zinc-950 ring-1 ring-white/10 dark:bg-none dark:ring-0 shrink-0"
                    imgClassName="object-cover dark:mix-blend-screen"
                    fallbackIcon={<FolderOpen className="h-4 w-4" />}
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h2 className="text-sm font-semibold">1. Source Folder</h2>
                      {step1Done && (
                        <Badge variant="success">
                          {selectedAlbum
                            ? `${selectedAlbum.name} (${selectedAlbum.photo_count})`
                            : albums.length > 0
                            ? `${albums.length} album(s) ready`
                            : "Ready"}
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                      Scan a Google Drive or OneDrive folder, or search already-indexed albums
                    </p>
                  </div>
                </div>
              </div>

              <div className="px-5 pb-5 pt-1 border-t border-zinc-200/70 dark:border-white/10 space-y-4">
                    <form onSubmit={handleDriveScan} className="space-y-3 pt-3">
                      <div className="flex flex-col sm:flex-row gap-2">
                        <div className="relative flex-1 flex items-center">
                          <span className="pointer-events-none absolute left-3 flex items-center text-zinc-400">
                            {provider === "onedrive" ? (
                              <Cloud className="h-4 w-4 text-sky-500" />
                            ) : provider === "gdrive" ? (
                              <HardDrive className="h-4 w-4 text-emerald-500" />
                            ) : (
                              <Cloud className="h-4 w-4" />
                            )}
                          </span>
                          <input
                            type="text"
                            value={driveUrl}
                            onChange={(e) => setDriveUrl(e.target.value)}
                            placeholder="Paste Google Drive or OneDrive folder URL..."
                            className="w-full min-h-[44px] rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white/80 dark:bg-zinc-950/80 pl-9 pr-20 text-sm placeholder:text-zinc-400 focus:border-blue-500 focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={handlePasteUrl}
                            className="absolute right-1.5 inline-flex items-center gap-1 rounded-lg px-2.5 min-h-[34px] text-xs font-medium text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                          >
                            <ClipboardPaste className="h-3.5 w-3.5" />
                            <span>Paste</span>
                          </button>
                        </div>

                        <Button
                          type="submit"
                          variant="emerald"
                          loading={scanningDrive}
                          disabled={!driveUrl.trim()}
                        >
                          Scan Folder
                        </Button>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-zinc-500 dark:text-zinc-400">
                        <label className="inline-flex items-center gap-2 cursor-pointer min-h-[36px]">
                          <input
                            type="checkbox"
                            checked={usePublicApiKey}
                            onChange={(e) => setUsePublicApiKey(e.target.checked)}
                            className="h-4 w-4 rounded border-zinc-400 accent-emerald-600"
                          />
                          <span>Use public Drive API key (skip OAuth)</span>
                        </label>

                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() => {
                              const next = !driveBrowserOpen;
                              setDriveBrowserOpen(next);
                              if (next && driveFolders.length === 0) {
                                loadDriveFolder("root", undefined, true);
                              }
                            }}
                            icon={<FolderOpen className="h-3.5 w-3.5" />}
                          >
                            {driveBrowserOpen ? "Hide Drive Folders" : "Browse My Drive"}
                          </Button>
                          <select
                            value={selectedAlbumId}
                            onChange={(e) => setSelectedAlbumId(e.target.value)}
                            aria-label="Filter album"
                            className="min-h-[38px] rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-1.5 text-xs text-zinc-800 dark:text-zinc-200"
                          >
                            <option value="">All Indexed Albums</option>
                            {albums.map((a) => (
                              <option key={a.id} value={a.id}>
                                {a.name} ({a.photo_count})
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    </form>

                    {driveBrowserOpen && (
                      <div className="rounded-xl border border-zinc-200 dark:border-white/10 bg-zinc-50/70 dark:bg-white/[0.03] p-3 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1 text-xs">
                            {driveBreadcrumbs.map((crumb, idx) => (
                              <React.Fragment key={crumb.id}>
                                {idx > 0 && <span className="text-zinc-400">/</span>}
                                <button
                                  type="button"
                                  onClick={() => loadDriveFolder(crumb.id, crumb.name)}
                                  className="font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                                >
                                  {crumb.name}
                                </button>
                              </React.Fragment>
                            ))}
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              loadDriveFolder(
                                driveBreadcrumbs[driveBreadcrumbs.length - 1]?.id || "root"
                              )
                            }
                            className="text-[11px] text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 cursor-pointer"
                          >
                            Refresh
                          </button>
                        </div>

                        {loadingDriveFolders ? (
                          <div className="py-4 text-center text-xs text-zinc-500">
                            Loading your Google Drive folders...
                          </div>
                        ) : driveBrowserNeedsAuth ? (
                          <div className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs text-zinc-500">
                            <span>Sign in with Google Drive to browse your folders.</span>
                            <Button
                              type="button"
                              variant="primary"
                              size="sm"
                              onClick={async () => {
                                try {
                                  const { auth_url } = await api.googleLoginUrl();
                                  window.location.href = auth_url;
                                } catch (err) {
                                  setError(
                                    err instanceof Error ? err.message : "Failed to start Google sign-in"
                                  );
                                }
                              }}
                            >
                              Connect Google Drive
                            </Button>
                          </div>
                        ) : driveFolders.length === 0 ? (
                          <div className="py-3 text-center text-xs text-zinc-500">
                            No subfolders here. You can select this folder or go back up.
                          </div>
                        ) : (
                          <div className="max-h-48 overflow-y-auto divide-y divide-zinc-200/70 dark:divide-white/10">
                            {driveFolders.map((folder) => (
                              <div
                                key={folder.id}
                                className="flex items-center justify-between gap-2 py-1.5 px-1 text-xs"
                              >
                                <button
                                  type="button"
                                  onClick={() => loadDriveFolder(folder.id, folder.name)}
                                  className="flex items-center gap-2 min-w-0 flex-1 text-left font-medium hover:text-blue-600 dark:hover:text-blue-400 cursor-pointer"
                                >
                                  <FolderOpen className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                                  <span className="truncate">{folder.name}</span>
                                </button>
                                <Button
                                  type="button"
                                  variant="emerald"
                                  size="sm"
                                  onClick={() => {
                                    setDriveUrl(`https://drive.google.com/drive/folders/${folder.id}`);
                                    setUsePublicApiKey(false);
                                    setDriveBrowserOpen(false);
                                  }}
                                >
                                  Select
                                </Button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {scanningDrive && (
                      <LoadingProgressBar
                        label={
                          scanJob
                            ? `Scanning folder (${scanJob.status})...`
                            : "Starting cloud folder scan..."
                        }
                        current={scanJob?.processed_items}
                        total={scanJob?.total_items}
                        hint={
                          scanEta
                            ? `Detecting faces and generating thumbnails · ${scanEta}`
                            : "Indexing photos and detecting faces in the background..."
                        }
                      />
                    )}

                    {scanSuccessMsg && !scanningDrive && (
                      <motion.div
                        initial={{ opacity: 0, scale: 0.96 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={spring}
                        className="flex items-center gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs font-medium text-emerald-600 dark:text-emerald-400"
                      >
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                        <span>{scanSuccessMsg}</span>
                      </motion.div>
                    )}

                    {albums.length === 0 && !scanningDrive && !driveUrl && (
                      <EmptyState
                        illustration="/assets/empty/empty-no-folder.webp"
                        title="No folders indexed yet"
                        description="Paste a Google Drive or OneDrive link above to scan photos and detect faces."
                      />
                    )}

                    <div className="pt-1">
                      <span className="text-xs text-zinc-500 dark:text-zinc-400">
                        {albums.length > 0
                          ? `${albums.length} indexed album(s) ready in this session.`
                          : "Paste a Drive link above and click Scan, or select an existing album."}
                      </span>
                    </div>
                  </div>
            </Card>
          </div>

          {/* STEP 2: SELFIE */}
          <div ref={step2Ref}>
            <Card variant="glass" className="overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                <div className="flex items-center gap-3 min-w-0">
                  <Illustration
                    src="/assets/steps/step-selfie.webp"
                    alt="Reference selfies"
                    width={44}
                    height={44}
                    className="h-10 w-10 rounded-xl overflow-hidden bg-gradient-to-br from-zinc-900 to-zinc-950 ring-1 ring-white/10 dark:bg-none dark:ring-0 shrink-0"
                    imgClassName="object-cover dark:mix-blend-screen"
                    fallbackIcon={<Camera className="h-4 w-4" />}
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-sm font-semibold">2. Reference Selfies</h2>
                      <Badge variant="info">{selfies.length}/5</Badge>
                      <Badge variant={selfies.length > 1 ? "success" : "default"}>
                        {selfies.length > 1
                          ? "Co-occurrence (All Together)"
                          : "Single Person Match"}
                      </Badge>
                    </div>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                      Upload, paste (Ctrl+V), or capture 1–5 selfies for single or group matching
                    </p>
                  </div>
                </div>
              </div>

              <div className="px-5 pb-5 pt-4 border-t border-zinc-200/70 dark:border-white/10 space-y-5">
                    {/* Dropzone + capture buttons */}
                    <div
                      onDragOver={(e) => {
                        e.preventDefault();
                        setIsDraggingOver(true);
                      }}
                      onDragLeave={() => setIsDraggingOver(false)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setIsDraggingOver(false);
                        addSelfieFiles(Array.from(e.dataTransfer.files || []));
                      }}
                      className={`rounded-2xl border-2 border-dashed p-5 text-center transition-colors ${
                        isDraggingOver
                          ? "border-blue-500 bg-blue-500/10"
                          : "border-zinc-300 dark:border-zinc-700/80 bg-zinc-50/70 dark:bg-zinc-950/40"
                      }`}
                    >
                      <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
                        Drop 1–5 selfies here, press Ctrl+V to paste, or pick a source
                      </p>
                      <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                        Add multiple people&apos;s selfies to find group photos where everyone appears together
                      </p>

                      <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                        <Button
                          variant="secondary"
                          size="md"
                          onClick={() => (cameraOpen ? stopCamera() : startCamera())}
                          disabled={selfies.length >= 5 && !cameraOpen}
                          icon={<Camera className="h-4 w-4 text-blue-500" />}
                        >
                          Use Webcam
                        </Button>

                        <label className="sm:hidden inline-flex items-center justify-center gap-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white/80 dark:bg-zinc-900/80 min-h-[44px] px-4 text-sm font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer">
                          <Camera className="h-4 w-4 text-blue-500" />
                          <span>Mobile Camera</span>
                          <input
                            type="file"
                            accept="image/*"
                            capture="user"
                            onChange={handleFileUpload}
                            disabled={selfies.length >= 5}
                            className="hidden"
                          />
                        </label>

                        <label className="inline-flex items-center justify-center gap-2 rounded-xl bg-zinc-900 dark:bg-white text-white dark:text-zinc-950 min-h-[44px] sm:min-h-[40px] px-4 text-sm font-medium hover:opacity-90 cursor-pointer transition-opacity">
                          <Upload className="h-4 w-4" />
                          <span>Upload Selfies</span>
                          <input
                            type="file"
                            accept="image/*"
                            multiple
                            onChange={handleFileUpload}
                            disabled={selfies.length >= 5}
                            className="hidden"
                          />
                        </label>
                      </div>
                    </div>

                    {/* Animated Selfie Thumbnails */}
                    <AnimatePresence>
                      {selfies.length > 0 && (
                        <motion.div
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -8 }}
                          className="grid grid-cols-3 sm:grid-cols-5 gap-3"
                        >
                          {selfies.map((s, idx) => (
                            <motion.div
                              key={s.id}
                              layout
                              initial={{ opacity: 0, scale: 0.85 }}
                              animate={{ opacity: 1, scale: 1 }}
                              exit={{ opacity: 0, scale: 0.85 }}
                              transition={spring}
                              className="relative aspect-square rounded-2xl overflow-hidden border border-zinc-200 dark:border-zinc-700 bg-zinc-900 shadow-sm"
                            >
                              <img
                                src={s.previewUrl}
                                alt={`Selfie ${idx + 1}`}
                                className="h-full w-full object-cover"
                              />
                              <button
                                type="button"
                                onClick={() => removeSelfie(s.id)}
                                aria-label={`Remove selfie ${idx + 1}`}
                                className="absolute top-1.5 right-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-black/75 text-white hover:bg-rose-600 transition-colors cursor-pointer"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                              <span className="absolute bottom-1.5 left-1.5 rounded-md bg-black/65 px-1.5 py-0.5 text-[10px] font-medium text-white tabular-nums">
                                #{idx + 1}
                              </span>
                            </motion.div>
                          ))}
                        </motion.div>
                      )}
                    </AnimatePresence>

                    {/* Similarity Segmented Control + Fine-tune */}
                    <div className="rounded-2xl border border-zinc-200/80 dark:border-white/10 bg-zinc-50/70 dark:bg-zinc-950/40 p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                            Match Sensitivity
                          </div>
                          <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                            Threshold: <span className="tabular-nums font-medium">{Math.round(minSimilarity * 100)}%</span> (Balanced works best for varied angles)
                          </div>
                        </div>

                        <div className="inline-flex rounded-xl bg-zinc-200/70 dark:bg-zinc-900 p-1 border border-zinc-200 dark:border-zinc-800">
                          {SIMILARITY_PRESETS.map((preset) => {
                            const active = activePreset === preset.id;
                            return (
                              <button
                                key={preset.id}
                                type="button"
                                onClick={() => setMinSimilarity(preset.value)}
                                className={`relative rounded-lg px-3 min-h-[36px] text-xs font-medium transition-colors cursor-pointer z-10 ${
                                  active
                                    ? "text-white"
                                    : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                                }`}
                              >
                                {active && (
                                  <motion.span
                                    layoutId="similarity-preset-pill"
                                    transition={spring}
                                    className="absolute inset-0 -z-10 rounded-lg bg-blue-600 shadow-sm"
                                  />
                                )}
                                {preset.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div>
                        <button
                          type="button"
                          aria-expanded={fineTuneOpen}
                          onClick={() => setFineTuneOpen((v) => !v)}
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200 cursor-pointer"
                        >
                          <SlidersHorizontal className="h-3.5 w-3.5" />
                          <span>Fine-tune threshold</span>
                          <ChevronDown
                            className={`h-3.5 w-3.5 transition-transform duration-150 ${
                              fineTuneOpen ? "rotate-180" : ""
                            }`}
                          />
                        </button>

                        <AnimatePresence initial={false}>
                          {fineTuneOpen && (
                            <motion.div
                              initial={{ height: 0, opacity: 0 }}
                              animate={{ height: "auto", opacity: 1 }}
                              exit={{ height: 0, opacity: 0 }}
                              transition={{ duration: 0.2, ease }}
                              className="overflow-hidden"
                            >
                              <div className="pt-3 flex items-center gap-3 text-xs">
                                <span className="text-zinc-500 tabular-nums w-24 shrink-0">
                                  Min: {Math.round(minSimilarity * 100)}%
                                </span>
                                <input
                                  type="range"
                                  min={0.25}
                                  max={0.75}
                                  step={0.05}
                                  value={minSimilarity}
                                  onChange={(e) =>
                                    setMinSimilarity(parseFloat(e.target.value))
                                  }
                                  className="flex-1 accent-blue-600 cursor-pointer"
                                />
                                <span className="text-[11px] text-zinc-400 hidden sm:inline">
                                  25% loose – 75% strict
                                </span>
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    </div>

                    <Button
                      variant="primary"
                      size="lg"
                      loading={searching}
                      disabled={selfies.length === 0}
                      onClick={runSelfieSearch}
                      icon={<Search className="h-4 w-4" />}
                      className="w-full"
                    >
                      {searching
                        ? "Matching Faces..."
                        : selfies.length > 1
                        ? `Find Photos With All ${selfies.length} People`
                        : "Find Matching Photos"}
                    </Button>
                  </div>
            </Card>
          </div>
        </div>

        {/* STEP 3: MATCHES */}
        <div ref={step3Ref}>
          <Card variant="glass" className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
              <div className="flex items-center gap-3 min-w-0">
                <Illustration
                  src="/assets/steps/step-results.webp"
                  alt="Matched photos"
                  width={44}
                  height={44}
                  className="h-10 w-10 rounded-xl overflow-hidden bg-gradient-to-br from-zinc-900 to-zinc-950 ring-1 ring-white/10 dark:bg-none dark:ring-0 shrink-0"
                  imgClassName="object-cover dark:mix-blend-screen"
                  fallbackIcon={<Users className="h-4 w-4" />}
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-sm font-semibold">3. Matched Photos</h2>
                    {results.length > 0 && (
                      <Badge variant="success">{results.length} found</Badge>
                    )}
                    {lastMode === "co_occurrence" && results.length > 0 && (
                      <Badge variant="info">Co-occurrence</Badge>
                    )}
                  </div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                    Tap any photo to inspect full screen, or select multiple to export or ZIP
                  </p>
                </div>
              </div>
            </div>

            <div className="px-5 pb-6 pt-4 border-t border-zinc-200/70 dark:border-white/10 space-y-5">
                    {searching && (
                      <div className="space-y-4">
                        <LoadingProgressBar
                          label="Analyzing selfie & matching faces across your indexed photos..."
                          hint="First search after server startup may take ~10–20s to warm up the AI model."
                        />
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
                      </div>
                    )}

                    {exportingDrive && (
                      <LoadingProgressBar
                        label="Exporting matched photos to cloud drive..."
                        hint="Creating folder and uploading selected photos."
                      />
                    )}

                    {!searching && results.length === 0 ? (
                      <EmptyState
                        illustration="/assets/empty/empty-no-matches.webp"
                        title={
                          hasSearched
                            ? "No matching photos found"
                            : "No selfie matches yet"
                        }
                        description={
                          hasSearched
                            ? "Try switching sensitivity to Loose or adding a clearer front-facing selfie above."
                            : "Capture or upload 1–5 selfies above and click Find Matching Photos."
                        }
                      />
                    ) : null}

                    {!searching && results.length > 0 && (
                      <div className="space-y-6">
                        {/* Summary Header */}
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-center gap-2 text-sm font-semibold tabular-nums">
                            <span>
                              {results.length} Matched Photo
                              {results.length === 1 ? "" : "s"}
                            </span>
                            {bestMatches.length > 0 && possibleMatches.length > 0 && (
                              <span className="text-xs font-normal text-zinc-500 dark:text-zinc-400">
                                ({bestMatches.length} best · {possibleMatches.length} possible)
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <div className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 px-2.5 min-h-[38px] text-xs">
                              <ArrowUpDown className="h-3.5 w-3.5 text-zinc-400" />
                              <select
                                aria-label="Sort matches"
                                value={sortMode}
                                onChange={(e) => setSortMode(e.target.value as SortMode)}
                                className="bg-transparent font-medium text-zinc-700 dark:text-zinc-200 focus:outline-none cursor-pointer"
                              >
                                <option value="similarity" className="dark:bg-zinc-900">
                                  Highest Match
                                </option>
                                <option value="quality" className="dark:bg-zinc-900">
                                  Best Quality
                                </option>
                                <option value="name" className="dark:bg-zinc-900">
                                  File Name
                                </option>
                              </select>
                            </div>

                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() =>
                                setSelectedPhotos(
                                  selectedPhotos.size === results.length
                                    ? new Set()
                                    : new Set(results.map((r) => r.photo_id))
                                )
                              }
                            >
                              {selectedPhotos.size === results.length
                                ? "Clear Selection"
                                : "Select All"}
                            </Button>

                            {selectedPhotos.size === 0 && (
                              <>
                                <Button
                                  variant="emerald"
                                  size="sm"
                                  loading={exportingDrive}
                                  onClick={handleDriveExport}
                                  icon={<Cloud className="h-3.5 w-3.5" />}
                                >
                                  Drive
                                </Button>
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  loading={exportingDrive}
                                  onClick={handleOneDriveExport}
                                  icon={<Cloud className="h-3.5 w-3.5 text-sky-500" />}
                                >
                                  OneDrive
                                </Button>
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  onClick={handleSaveCollection}
                                  icon={<Layers className="h-3.5 w-3.5" />}
                                >
                                  Save
                                </Button>
                                <Button
                                  variant="primary"
                                  size="sm"
                                  loading={downloadingZip}
                                  onClick={handleZip}
                                  icon={<Download className="h-3.5 w-3.5" />}
                                >
                                  ZIP All
                                </Button>
                              </>
                            )}
                          </div>
                        </div>

                        {/* Best Matches Section */}
                        {bestMatches.length > 0 && (
                          <div className="space-y-3">
                            <div className="flex items-center justify-between">
                              <h3 className="text-xs font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                                Best Matches ({bestMatches.length})
                              </h3>
                            </div>
                            <div className="grid gap-4 grid-cols-2 sm:grid-cols-3 md:grid-cols-4">
                              {bestMatches.map((photo) => (
                                <PhotoTile
                                  key={photo.photo_id}
                                  id={photo.photo_id}
                                  fileName={photo.file_name}
                                  confidence={photo.min_similarity}
                                  selected={selectedPhotos.has(photo.photo_id)}
                                  onToggleSelect={togglePhoto}
                                  onOpenLightbox={() =>
                                    setLightboxIndex(
                                      photoIndexById.get(photo.photo_id) ?? 0
                                    )
                                  }
                                />
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Possible Matches Section */}
                        {possibleMatches.length > 0 && (
                          <div className="space-y-3">
                            <div className="flex items-center justify-between">
                              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                                Possible Matches ({possibleMatches.length})
                              </h3>
                            </div>
                            <div className="grid gap-4 grid-cols-2 sm:grid-cols-3 md:grid-cols-4">
                              {possibleMatches.map((photo) => (
                                <PhotoTile
                                  key={photo.photo_id}
                                  id={photo.photo_id}
                                  fileName={photo.file_name}
                                  confidence={photo.min_similarity}
                                  selected={selectedPhotos.has(photo.photo_id)}
                                  onToggleSelect={togglePhoto}
                                  onOpenLightbox={() =>
                                    setLightboxIndex(
                                      photoIndexById.get(photo.photo_id) ?? 0
                                    )
                                  }
                                />
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
          </Card>
        </div>
      </div>

      {/* Webcam Modal */}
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
                  playsInline
                  muted
                  className={`h-full w-full object-cover ${
                    facingMode === "user" ? "-scale-x-100" : ""
                  }`}
                />

                {/* SVG Oval Face Guide */}
                <svg
                  viewBox="0 0 400 300"
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 h-full w-full"
                >
                  <defs>
                    <mask id="face-oval-mask">
                      <rect width="400" height="300" fill="white" />
                      <ellipse cx="200" cy="145" rx="76" ry="98" fill="black" />
                    </mask>
                  </defs>
                  <rect
                    width="400"
                    height="300"
                    fill="rgba(9, 9, 11, 0.45)"
                    mask="url(#face-oval-mask)"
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

                {/* 3-2-1 Countdown Overlay */}
                <AnimatePresence>
                  {countdown !== null && (
                    <motion.div
                      key={countdown}
                      initial={{ scale: 1.5, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      exit={{ scale: 0.7, opacity: 0 }}
                      transition={{ duration: 0.25, ease }}
                      className="pointer-events-none absolute inset-0 flex items-center justify-center"
                    >
                      <span className="flex h-20 w-20 items-center justify-center rounded-full bg-black/65 backdrop-blur-md border border-white/25 text-4xl font-bold text-white tabular-nums">
                        {countdown}
                      </span>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Shutter Flash */}
                <AnimatePresence>
                  {shutterFlash && (
                    <motion.div
                      initial={{ opacity: 0.9 }}
                      animate={{ opacity: 0 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.22 }}
                      className="pointer-events-none absolute inset-0 bg-white"
                    />
                  )}
                </AnimatePresence>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 p-4 bg-zinc-900/90 border-t border-white/10">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={toggleFacingMode}
                  icon={<RefreshCw className="h-3.5 w-3.5" />}
                  className="border-white/15 bg-white/5 text-zinc-200 hover:bg-white/10"
                >
                  Flip
                </Button>

                <div className="flex items-center gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={captureFromWebcam}
                    disabled={selfies.length >= 5 || countdown !== null}
                    className="border-white/15 bg-white/5 text-zinc-200 hover:bg-white/10"
                  >
                    Instant Snap
                  </Button>
                  <Button
                    variant="primary"
                    size="md"
                    onClick={startCountdownCapture}
                    disabled={selfies.length >= 5 || countdown !== null}
                    icon={<Camera className="h-4 w-4" />}
                  >
                    {countdown !== null ? `Capturing ${countdown}...` : "Capture (3s)"}
                  </Button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Sticky Selection Action Bar */}
      <SelectionBar
        selectedCount={selectedPhotos.size}
        totalCount={results.length}
        onClear={() => setSelectedPhotos(new Set())}
        onSelectAll={() => setSelectedPhotos(new Set(results.map((r) => r.photo_id)))}
        onExportDrive={handleDriveExport}
        onExportOneDrive={handleOneDriveExport}
        onSaveCollection={handleSaveCollection}
        onDownloadZip={handleZip}
        exporting={exportingDrive}
        downloadingZip={downloadingZip}
      />

      {/* Full-screen Lightbox */}
      <Lightbox
        photos={lightboxPhotos}
        activeIndex={lightboxIndex}
        onClose={() => setLightboxIndex(null)}
        onNavigate={setLightboxIndex}
        selectedIds={selectedPhotos}
        onToggleSelect={togglePhoto}
      />
    </AppShell>
  );
}
