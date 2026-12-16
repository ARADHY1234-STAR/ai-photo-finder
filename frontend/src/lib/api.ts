export const API_BASE =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8001/api/v1";

const SESSION_KEY = "ai_photo_finder_session_id";

export function getSessionId(): string {
  if (typeof window === "undefined") return "";
  let id = window.localStorage.getItem(SESSION_KEY);
  if (!id) {
    id =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(SESSION_KEY, id);
  }
  document.cookie = `ai_photo_session=${encodeURIComponent(id)}; path=/; SameSite=Lax`;
  return id;
}

function sessionHeaders(): Record<string, string> {
  const sid = getSessionId();
  return sid ? { "X-Session-ID": sid } : {};
}

export interface HealthResponse {
  status: string;
  app: string;
  environment: string;
  services: {
    database: { healthy: boolean; detail: string };
    redis: { healthy: boolean; detail: string };
  };
}

export interface CloudConnection {
  id: string;
  provider: string;
  account_email: string | null;
  status: string;
  token_expires_at: string | null;
}

export interface AlbumItem {
  id: string;
  name: string;
  provider: string;
  source_path_or_id: string;
  status: string;
  photo_count: number;
  last_scanned_at: string | null;
}

export interface PhotoItem {
  id?: string;
  photo_id?: string;
  album_id: string;
  file_name: string;
  width?: number | null;
  height?: number | null;
  taken_at: string | null;
  camera_model?: string | null;
  blur_score: number | null;
  quality_score: number | null;
  processing_status?: string;
  avg_confidence?: number;
  matched_person_count?: number;
}

export interface PersonItem {
  id: string;
  name: string;
  is_named: boolean;
  cover_face_id: string | null;
  face_count: number;
}

export interface JobItem {
  id: string;
  album_id: string | null;
  job_type: string;
  celery_task_id?: string | null;
  status: string;
  total_items: number;
  processed_items: number;
  failed_items: number;
  metadata_json?: Record<string, unknown> | null;
  error_message: string | null;
  started_at: string | null;
  finished_at: string | null;
}

export interface CollectionItem {
  id: string;
  name: string;
  description: string | null;
  share_token: string | null;
  cloud_export_url: string | null;
  photo_count: number;
  created_at: string;
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...sessionHeaders(),
      ...(init?.headers || {}),
    },
    cache: "no-store",
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(errText || `Request failed: ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export function thumbnailUrl(photoId: string): string {
  return `${API_BASE}/photos/${photoId}/thumbnail`;
}

export function faceCropUrl(faceId: string): string {
  return `${API_BASE}/faces/${faceId}/crop`;
}

export const api = {
  health: () => apiFetch<HealthResponse>("/health"),
  listConnections: () => apiFetch<CloudConnection[]>("/auth/connections"),
  googleLoginUrl: () =>
    apiFetch<{ auth_url: string; state: string }>(
      `/auth/google/login?session_id=${encodeURIComponent(getSessionId())}`
    ),
  microsoftLoginUrl: () =>
    apiFetch<{ auth_url: string; state: string }>(
      `/auth/microsoft/login?session_id=${encodeURIComponent(getSessionId())}`
    ),
  deleteConnection: (id: string) =>
    apiFetch<{ status: string }>(`/auth/connections/${id}`, { method: "DELETE" }),

  listGoogleFolders: (parentId = "root") =>
    apiFetch<{ parent_id: string; folders: { id: string; name: string }[] }>(
      `/cloud/google/folders?parent_id=${encodeURIComponent(parentId)}`
    ),
  scanGoogleFolder: (
    folder_id_or_url: string,
    album_name?: string,
    use_public_api_key = false,
    async_mode = false
  ) =>
    apiFetch<Record<string, unknown>>("/cloud/google/scan", {
      method: "POST",
      body: JSON.stringify({
        folder_id_or_url,
        album_name,
        run_face_detection: true,
        use_public_api_key,
        async_mode,
      }),
    }),
  exportToGoogleDrive: (
    photo_ids: string[],
    destination_folder_name: string,
    create_share_link = true,
    share_role: "writer" | "reader" = "writer"
  ) =>
    apiFetch<{
      destination_folder_id: string;
      destination_folder_name: string;
      exported_count: number;
      failed_count?: number;
      share_url: string | null;
      share_role?: string | null;
    }>("/cloud/google/export", {
      method: "POST",
      body: JSON.stringify({
        photo_ids,
        destination_folder_name,
        create_share_link,
        share_role,
      }),
    }),

  scanOneDriveFolder: (
    folder_id_or_url: string,
    album_name?: string,
    async_mode = false
  ) =>
    apiFetch<Record<string, unknown>>("/cloud/onedrive/scan", {
      method: "POST",
      body: JSON.stringify({ folder_id_or_url, album_name, run_face_detection: true, async_mode }),
    }),
  exportToOneDrive: (
    photo_ids: string[],
    destination_folder_name: string,
    create_share_link = true,
    share_type: "edit" | "view" = "edit"
  ) =>
    apiFetch<{
      destination_folder_id: string;
      destination_folder_name: string;
      exported_count: number;
      failed_count?: number;
      share_url: string | null;
      share_type?: string | null;
    }>("/cloud/onedrive/export", {
      method: "POST",
      body: JSON.stringify({
        photo_ids,
        destination_folder_name,
        create_share_link,
        share_type,
      }),
    }),

  listAlbums: () => apiFetch<AlbumItem[]>("/albums"),
  deleteAlbum: (albumId: string) =>
    apiFetch<{ status: string; album_id: string }>(`/albums/${albumId}`, { method: "DELETE" }),
  scanLocalFolder: (folder_path: string, album_name?: string) =>
    apiFetch<Record<string, unknown>>("/albums/local-scan", {
      method: "POST",
      body: JSON.stringify({ folder_path, album_name, run_face_detection: true }),
    }),

  listPhotos: (albumId?: string, limit = 100) =>
    apiFetch<{ count: number; photos: PhotoItem[] }>(
      `/photos?limit=${limit}${albumId ? `&album_id=${encodeURIComponent(albumId)}` : ""}`
    ),
  deletePhoto: (photoId: string) =>
    apiFetch<{ status: string; photo_id: string }>(`/photos/${photoId}`, { method: "DELETE" }),

  listPersons: () => apiFetch<PersonItem[]>("/persons"),
  clusterPersons: () =>
    apiFetch<{ faces_clustered: number; persons_created: number; unclustered: number }>(
      "/persons/cluster",
      {
        method: "POST",
        body: JSON.stringify({ min_cluster_size: 2, cluster_selection_epsilon: 0.75 }),
      }
    ),
  renamePerson: (personId: string, name: string) =>
    apiFetch<{ id: string; name: string; is_named: boolean; merged?: boolean }>(`/persons/${personId}`, {
      method: "PATCH",
      body: JSON.stringify({ name }),
    }),
  deletePerson: (personId: string) =>
    apiFetch<{ status: string; person_id: string }>(`/persons/${personId}`, {
      method: "DELETE",
    }),

  searchPersons: (payload: {
    include_all: string[];
    include_any: string[];
    exclude: string[];
    min_confidence?: number;
    min_quality?: number;
    sort_by?: string;
  }) =>
    apiFetch<{ count: number; results: PhotoItem[] }>("/search/persons", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  searchSelfie: async (file: File, minSimilarity = 0.35) => {
    const formData = new FormData();
    formData.append("file", file);
    const res = await fetch(
      `${API_BASE}/search/selfie?min_similarity=${minSimilarity}`,
      { method: "POST", headers: sessionHeaders(), body: formData }
    );
    if (!res.ok) {
      throw new Error(await res.text());
    }
    return res.json() as Promise<{
      count: number;
      matches: Array<{
        face_id: string;
        photo_id: string;
        file_name: string;
        person_id: string | null;
        person_name: string | null;
        similarity: number;
        det_score: number;
      }>;
    }>;
  },

  searchSelfies: async (
    files: File[],
    minSimilarity = 0.4,
    albumId?: string,
    mode: "same_person" | "co_occurrence" = "same_person"
  ) => {
    const formData = new FormData();
    files.forEach((f) => formData.append("files", f));
    const params = new URLSearchParams({
      min_similarity: String(minSimilarity),
      mode,
    });
    if (albumId) params.set("album_id", albumId);
    const res = await fetch(`${API_BASE}/search/selfies?${params.toString()}`, {
      method: "POST",
      headers: sessionHeaders(),
      body: formData,
    });
    if (!res.ok) {
      throw new Error(await res.text());
    }
    return res.json() as Promise<{
      count: number;
      selfie_count: number;
      mode: "single" | "same_person" | "co_occurrence";
      results: Array<{
        photo_id: string;
        album_id: string;
        file_name: string;
        source_ref: string;
        thumbnail_path: string | null;
        taken_at: string | null;
        quality_score: number | null;
        min_similarity: number;
        avg_similarity: number;
        matched_faces: Array<{
          selfie_index: number;
          face_id: string;
          similarity: number;
        }>;
      }>;
    }>;
  },

  indexAiVisual: () =>
    apiFetch<{ indexed: number; failed: number }>("/search/ai/index", { method: "POST" }),
  searchAi: (query: string, minSimilarity = 0.15) =>
    apiFetch<{
      count: number;
      results: Array<{
        photo_id: string;
        file_name: string;
        quality_score: number | null;
        similarity: number;
      }>;
    }>("/search/ai", {
      method: "POST",
      body: JSON.stringify({ query, min_similarity: minSimilarity }),
    }),

  listJobs: () => apiFetch<JobItem[]>("/jobs"),
  getJob: (jobId: string) => apiFetch<JobItem>(`/jobs/${jobId}`),
  pollJobUntilDone: async (
    jobId: string,
    onUpdate?: (job: JobItem) => void,
    intervalMs = 1500
  ): Promise<JobItem> => {
    while (true) {
      const job = await apiFetch<JobItem>(`/jobs/${jobId}`);
      onUpdate?.(job);
      if (job.status === "completed" || job.status === "failed") {
        if (job.status === "failed") {
          throw new Error(job.error_message || "Background job failed");
        }
        return job;
      }
      await new Promise((r) => setTimeout(r, intervalMs));
    }
  },
  listCollections: () => apiFetch<CollectionItem[]>("/collections"),
  createCollection: (name: string, description: string, photo_ids: string[]) =>
    apiFetch<{ id: string; name: string; share_token: string; photo_count: number }>(
      "/collections",
      {
        method: "POST",
        body: JSON.stringify({ name, description, photo_ids }),
      }
    ),

  downloadZip: async (photo_ids: string[], archive_name = "ai_photo_finder_export.zip") => {
    const res = await fetch(`${API_BASE}/export/zip`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...sessionHeaders() },
      body: JSON.stringify({ photo_ids, archive_name }),
    });
    if (!res.ok) throw new Error(await res.text());
    return res.blob();
  },

  clearSession: () =>
    apiFetch<{ status: string; albums_removed: number; files_removed: number }>(
      "/privacy/session",
      { method: "DELETE" }
    ),
};
