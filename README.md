# AI Photo Finder & Group Sorter

An intelligent, local-first AI photo discovery, facial recognition, and cloud organization platform for Google Drive, OneDrive, and local photo libraries.

## Features (Planned & In-Progress)
- **Cloud & Local Ingestion:** Connect Google Drive and OneDrive via OAuth 2.0 (including shared links), recursively scan folders, extract EXIF/GPS metadata, and detect duplicates.
- **Local AI Facial Recognition:** SCRFD face detection, ArcFace 512-d embeddings, pgvector similarity search, and HDBSCAN person clustering.
- **Multi-Person Boolean Search:** Single, pair, group, `AND`, `OR`, and `NOT` person queries.
- **Natural-Language Visual Search:** CLIP / SigLIP embeddings combined with facial and EXIF filters.
- **Organization & Export:** Quality/blur ranking, personal collections, direct cloud folder export, shareable links, and ZIP download.

## Documentation
- [ARCHITECTURE.md](./ARCHITECTURE.md) — System design, database schema, AI & ingestion pipelines
- [DEVELOPMENT_PROGRESS.md](./DEVELOPMENT_PROGRESS.md) — Milestone-by-milestone progress log
- `SETUP.md` *(coming in Stage 2)* — Local environment and Docker setup instructions
- `API_DOCUMENTATION.md` *(coming in Stage 2)* — REST API reference
