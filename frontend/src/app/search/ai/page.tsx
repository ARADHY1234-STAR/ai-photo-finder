"use client";

import React, { useEffect, useRef, useState } from "react";
import { Camera, Sparkles, Upload, X } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Badge, Card, EmptyState, ErrorBanner, LoadingProgressBar } from "@/components/ui";
import { api, thumbnailUrl } from "@/lib/api";

export default function AISearchPage() {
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
      setStatusMsg(`Indexed ${res.indexed} photos for CLIP visual search (${res.failed} failed).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Visual indexing failed");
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
    } catch (err) {
      setError(err instanceof Error ? err.message : "Natural-language search failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AppShell
      title="AI Visual & Selfie Search"
      subtitle="Find photos by reference selfie similarity or natural-language CLIP queries"
      actions={
        <button
          onClick={handleIndexVisual}
          disabled={indexing}
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 px-3 py-2 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-50"
        >
          <Sparkles className="h-3.5 w-3.5 text-amber-500" />
          {indexing ? "Indexing..." : "Index Visual Embeddings"}
        </button>
      }
    >
      {error && <div className="mb-4"><ErrorBanner message={error} /></div>}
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
      {statusMsg && (
        <div className="mb-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-500">
          {statusMsg}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2 mb-8">
        <Card className="p-6">
          <h2 className="font-semibold flex items-center gap-2 mb-3">
            <Upload className="h-4 w-4 text-blue-500" /> Search by Reference Selfie
          </h2>
          <p className="text-xs text-zinc-500 mb-4">
            Upload a selfie to extract its 512-d ArcFace embedding and rank matching photos via pgvector.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <input
              type="file"
              accept="image/*"
              onChange={handleSelfieUpload}
              disabled={loading}
              className="block flex-1 min-w-[200px] text-sm text-zinc-400 file:mr-4 file:rounded-lg file:border-0 file:bg-blue-600 file:px-4 file:py-2 file:text-sm file:font-medium file:text-white hover:file:bg-blue-500"
            />
            {!cameraOpen ? (
              <button
                type="button"
                onClick={startCamera}
                disabled={loading}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 px-3.5 py-2 text-sm font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-50"
              >
                <Camera className="h-4 w-4 text-blue-500" /> Use Live Camera
              </button>
            ) : (
              <button
                type="button"
                onClick={stopCamera}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 px-3.5 py-2 text-sm font-medium text-rose-500 hover:bg-rose-500/10"
              >
                <X className="h-4 w-4" /> Close Camera
              </button>
            )}
          </div>

          {cameraOpen && (
            <div className="mt-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-black p-3">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="w-full max-h-64 rounded-lg object-cover -scale-x-100"
              />
              <div className="mt-3 flex justify-end">
                <button
                  type="button"
                  onClick={captureAndSearch}
                  disabled={loading}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-500 disabled:opacity-50"
                >
                  <Camera className="h-4 w-4" /> Capture &amp; Search
                </button>
              </div>
            </div>
          )}
          <div className="mt-4 flex items-center justify-between gap-3 text-xs text-zinc-400">
            <span>Min Similarity: {Math.round(minSimilarity * 100)}%</span>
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
              className="w-40 accent-blue-600"
            />
          </div>
        </Card>

        <Card className="p-6">
          <h2 className="font-semibold flex items-center gap-2 mb-3">
            <Sparkles className="h-4 w-4 text-amber-500" /> Natural-Language Visual Search (CLIP)
          </h2>
          <form onSubmit={handleNlSearch} className="flex gap-2">
            <input
              type="text"
              value={nlQuery}
              onChange={(e) => setNlQuery(e.target.value)}
              placeholder='e.g. "wearing a black shirt at the beach"'
              className="flex-1 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={loading}
              className="rounded-lg bg-amber-600 px-4 py-2 text-sm font-medium text-white hover:bg-amber-500 disabled:opacity-50"
            >
              Search
            </button>
          </form>
        </Card>
      </div>

      {nlResults.length > 0 && (
        <div className="mb-8">
          <h3 className="text-sm font-semibold mb-3">Visual Search Matches ({nlResults.length})</h3>
          <div className="grid gap-4 grid-cols-2 sm:grid-cols-3 md:grid-cols-4">
            {nlResults.map((r) => (
              <Card key={r.photo_id} className="overflow-hidden">
                <div className="aspect-square bg-zinc-900">
                  <img
                    src={thumbnailUrl(r.photo_id)}
                    alt={r.file_name}
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="p-3 flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-medium">{r.file_name}</span>
                  <Badge variant="success">{Math.round(r.similarity * 100)}%</Badge>
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      {selfieMatches.length > 0 ? (
        <div>
          <h3 className="text-sm font-semibold mb-3">Selfie Matches ({selfieMatches.length})</h3>
          <div className="grid gap-4 grid-cols-2 sm:grid-cols-3 md:grid-cols-4">
            {selfieMatches.map((m) => (
              <Card key={m.face_id} className="overflow-hidden">
                <div className="aspect-square bg-zinc-900">
                  <img
                    src={thumbnailUrl(m.photo_id)}
                    alt={m.file_name}
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="p-3 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate text-xs font-medium">{m.file_name}</div>
                    <div className="text-[11px] text-zinc-500">{m.person_name || "Unassigned"}</div>
                  </div>
                  <Badge variant="success">{Math.round(m.similarity * 100)}%</Badge>
                </div>
              </Card>
            ))}
          </div>
        </div>
      ) : (
        nlResults.length === 0 && (
          <EmptyState
            title="Search by selfie or natural language"
            description="Upload a selfie or index visual embeddings and search with any descriptive phrase."
          />
        )
      )}
    </AppShell>
  );
}
