# Development Progress

## Stage 0: Environment & Prerequisites — Completed
- Verified Python `3.12.10`, Node.js `v26.12.1`, npm `11.20.0`, Git `2.56.1`.
- Verified Docker `29.10.1` installed.
- Confirmed hardware: 12 logical CPU cores, 16 GB RAM, NVIDIA GeForce GTX 1650 (4 GB VRAM), 254.73 GB free on `D:\`.

## Stage 1: Project Architecture — Completed
- Created `ARCHITECTURE.md` with full system design, database schema, cloud ingestion pipeline, AI pipeline, background job architecture, and folder structure.
- Created `README.md` and `DEVELOPMENT_PROGRESS.md`.

## Stage 2: Development Foundation — Completed
- Created `docker-compose.yml` (`pgvector/pgvector:pg16` and `redis:7-alpine`), `.env.example`, `.env`, and `.gitignore`.
- Built FastAPI backend foundation, Alembic setup, Celery app, `/health` and `/api/v1/health`.
- Initialized Next.js + TypeScript + Tailwind frontend in `frontend/` and verified `npm run build` passed.
- Verified PostgreSQL (`pgvector`) and Redis live health checks.
- Created `SETUP.md` and `API_DOCUMENTATION.md`.

## Stage 3: AI Engine — Completed
- Created SQLAlchemy models (`User`, `Album`, `Photo`, `Person`, `FaceDetection` with 512-d `pgvector` HNSW index, `ReferenceSelfie`, `Job`) and ran Alembic migration `268416b819de_initial_core_schema`.
- Installed AI/CV dependencies (`insightface`, `onnxruntime`, `opencv-python-headless`, `scikit-learn`, `Pillow`, `pillow-heif`, `imagehash`, `python-multipart`).
- Built local photo ingestion (`image_utils.py`, `local_ingestion.py`) with EXIF/GPS, SHA-256 & perceptual hashes, Laplacian blur/quality scoring, and 512px thumbnail generation.
- Built `FaceEngine` (InsightFace SCRFD + ArcFace) and `cluster_embeddings` (HDBSCAN + centroid similarity guard).
- Built multi-person boolean search (`AND`, `OR`, `NOT`, pairs, groups) and `pgvector` selfie similarity search (`search_service.py` + v1 API routers).
- Verified with `pytest -v`: **6/6 tests passed**.

## Stage 4: Cloud Integration — Google Drive Complete (OneDrive Deferred)
- Added `CloudConnection` model, Fernet token encryption (`security.py`), and Alembic migration `990253a7ce55_add_cloud_connections`.
- Implemented Google Drive OAuth 2.0 (`/api/v1/auth/google/login`, `/callback`, `/connections`), automatic token refresh, folder listing, shared folder URL resolution, recursive Drive ingestion, and Drive folder export with shareable links (`google_drive.py`, `auth_cloud.py`, `cloud_drive.py`).
- OneDrive deferred by user until later.

## Stage 5: Frontend Development — Completed
- Added `Collection` & `CollectionPhoto` models (Alembic migration `fd3d5ec9ea42_add_collections`) plus `/api/v1/photos`, `/api/v1/photos/{id}/thumbnail`, `/api/v1/faces/{id}/crop`, `/api/v1/jobs`, `/api/v1/collections`, and `/api/v1/export/zip`.
- Built responsive Next.js App Router UI with dark/light theme toggle, sidebar shell, loading skeletons, empty/error states, and all 14 views (`/`, `/auth`, `/dashboard`, `/connections`, `/albums`, `/scans`, `/faces`, `/persons`, `/search/people`, `/search/ai`, `/results`, `/collections`, `/export`, `/settings`).
- Verified `npm run build` (17/17 static/app routes) and `pytest -v` (**10/10 tests passed**).

## Stage 6: Advanced AI Features — Completed
- Added `ImageEmbedding` (512-d `pgvector` HNSW index) and `Event` models (`01dec49af3a5_add_image_embeddings_and_events`).
- Installed `open-clip-torch` (`ViT-B-32/laion2b_s34b_b79k`) and built `VisualSearchEngine` (`visual_engine.py`), `hybrid_visual_search` (`hybrid_search.py`), and `group_photos_into_events` (`event_service.py`).
- Exposed `/api/v1/search/ai`, `/api/v1/search/ai/index`, `/api/v1/events`, and `/api/v1/events/group`, and wired `/search/ai` in the frontend.

## Stage 7: End-to-End Testing — Completed
- Added `test_stage6_advanced.py` and `test_stage7_e2e.py` (testing local scan -> face detection -> HDBSCAN clustering -> person rename -> multi-person AND search -> event grouping -> collection -> ZIP export).
- Verified `pytest -v`: **12/12 tests passed** (13.11s).
- Verified `npm run build`: **Passed** (all 14 frontend routes).
- Remaining optional item: OneDrive (Microsoft Graph) integration whenever Azure App Registration credentials are added.

## Days 1–7 Alignment & Production Release — Completed
- **Days 1–2:** Added public Google Drive API-key folder scanning (`GOOGLE_API_KEY`), live `getUserMedia` webcam capture + front/rear camera toggle, and 1–5 reference selfie co-occurrence search (`POST /api/v1/search/selfies`) on `/search/selfie`.
- **Day 3:** Switched Google Drive export permissions to open edit (`{"type": "anyone", "role": "writer"}`), added per-file failure resilience, and wired one-click Drive export + copyable share links into `/search/selfie`, `/results`, and `/export`.
- **Day 4:** Implemented Microsoft Entra ID OAuth 2.0, OneDrive recursive folder & shared-link ingestion, and OneDrive export with anonymous edit links (`{"type": "edit", "scope": "anonymous"}`).
- **Day 5:** Added Celery + Redis background tasks (`scan_google_drive_task`, `scan_onedrive_task`, `export_google_drive_task`, `export_onedrive_task`), `GET /api/v1/jobs/{job_id}`, and live frontend progress polling.
- **Day 6:** Added `X-Session-ID` per-session user isolation, `FRONTEND_URL` OAuth redirects, automatic TTL cleanup (`privacy_cleanup.py` + 30-min Celery Beat schedule), `DELETE /api/v1/privacy/session`, and low-light CLAHE enhancement in `FaceEngine`.
- **Day 7:** Added PWA manifest/icon/mobile viewport (`manifest.webmanifest`, `icon.svg`, `layout.tsx`), mobile `capture="user"` camera fallback, and production containerization (`backend/Dockerfile`, `frontend/Dockerfile`, `docker-compose.prod.yml`, `Caddyfile`).
- **Final Audit:** `pytest -v` (**27/27 passed** in 11.65s) and `npm run build` (**19/19 routes passed**).
