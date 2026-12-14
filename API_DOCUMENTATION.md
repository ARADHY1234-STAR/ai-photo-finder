# API Documentation — AI Photo Finder & Group Sorter

Base URL: `http://localhost:8000`
API v1 Prefix: `/api/v1`
Interactive OpenAPI Docs: `http://localhost:8000/docs`

---

## Health Endpoints

### `GET /health`
Lightweight liveness check (`{"status": "alive"}`).

### `GET /api/v1/health`
Readiness check for PostgreSQL (`pgvector`) and Redis. Returns `200 OK` when healthy or `503 Service Unavailable` (`"status": "degraded"`).

---

## Albums & Local Ingestion

### `POST /api/v1/albums/local-scan`
Scan a local folder recursively, extract EXIF/GPS/hashes/blur scores, generate thumbnails, and run InsightFace face detection + ArcFace embeddings.
- **Body:** `{"folder_path": "D:\\Photos\\Trip", "album_name": "Trip", "run_face_detection": true}`

### `GET /api/v1/albums`
List ingested albums with photo counts and scan status.

---

## Persons & Face Clustering

### `POST /api/v1/persons/cluster`
Cluster non-overridden face embeddings using HDBSCAN + centroid similarity guard and create `Person` records.
- **Body:** `{"min_cluster_size": 2, "cluster_selection_epsilon": 0.75}`

### `GET /api/v1/persons`
List detected/named people ordered by face count.

### `PATCH /api/v1/persons/{person_id}`
Rename a person (`{"name": "Alice"}`) and mark `is_named = true`.

### `POST /api/v1/persons/reassign-face`
Manually assign a face detection to a person (`is_manual_override = true`).
- **Body:** `{"face_id": "<uuid>", "person_id": "<uuid>"}`

---

## Search

### `POST /api/v1/search/persons`
Multi-person boolean search supporting single, pair, group, `AND`, `OR`, and `NOT` queries.
- **Body:**
  ```json
  {
    "include_all": ["<person_a_uuid>", "<person_b_uuid>"],
    "include_any": [],
    "exclude": ["<person_c_uuid>"],
    "min_confidence": 0.5,
    "min_quality": 0.0,
    "sort_by": "date_desc",
    "limit": 100,
    "offset": 0
  }
  ```

### `POST /api/v1/search/selfie`
Upload a selfie (`multipart/form-data` `file`), extract its ArcFace embedding, and return matching faces/photos ranked by `pgvector` cosine similarity.

---

## Cloud Auth & Google Drive

### `GET /api/v1/auth/connections`
List connected cloud accounts and their token status.

### `GET /api/v1/auth/google/login`
Returns the Google OAuth 2.0 authorization URL (`?redirect=true` to redirect directly).

### `GET /api/v1/auth/google/callback`
Handles Google OAuth callback, encrypts tokens with Fernet, and stores the `CloudConnection`.

### `GET /api/v1/cloud/google/folders?parent_id=root`
List subfolders in Google Drive.

### `POST /api/v1/cloud/google/scan`
Scan a Drive folder ID or shared folder URL (`{"folder_id_or_url": "...", "run_face_detection": true}`).

### `POST /api/v1/cloud/google/export`
Create a destination Drive folder, copy/upload matched `photo_ids`, and optionally generate an `anyone` reader share link.

---

## Visual Search, Events, Collections & Export

### `POST /api/v1/search/ai/index`
Compute and store 512-d OpenCLIP (`ViT-B-32`) embeddings in `pgvector` for any unindexed photos.

### `POST /api/v1/search/ai`
Hybrid natural-language visual search combining OpenCLIP text similarity with optional `include_persons`, `exclude_persons`, and `min_quality` filters.

### `POST /api/v1/events/group?max_gap_hours=6.0`
Group user photos into timeline events using EXIF timestamp gaps and GPS proximity.

### `GET /api/v1/events`
List grouped timeline events.

### `GET /api/v1/photos`, `GET /api/v1/photos/{photo_id}/thumbnail`, `GET /api/v1/faces/{face_id}/crop`
List indexed photos and stream cached 512px thumbnails or 160px face crops.

### `GET /api/v1/jobs`
List background/ingestion job statuses and progress.

### `GET /api/v1/collections`, `POST /api/v1/collections`
List or create photo collections with generated share tokens.

### `POST /api/v1/export/zip`
Download selected `photo_ids` as a ZIP archive.
