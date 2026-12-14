# Setup Guide — AI Photo Finder & Group Sorter

## Prerequisites
- **Python 3.12+**
- **Node.js 20+** and **npm**
- **Docker Desktop** (with Docker Compose v2)
- **Git**

---

## 1. Environment Variables
Copy `.env.example` to `.env` in the repository root and set secure secrets:
```powershell
Copy-Item .env.example .env
```
Update `SECRET_KEY` and `TOKEN_ENCRYPTION_KEY` (Fernet base64 32-byte key) in `.env`.

---

## 2. Start Infrastructure (PostgreSQL + pgvector & Redis)
```powershell
docker compose up -d
docker compose ps
```
Verify both `ai_photo_finder_db` and `ai_photo_finder_redis` report `healthy`.

---

## 3. Backend Setup (FastAPI + Celery)
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -e ".[dev]"
```

Run backend tests:
```powershell
pytest -v
```

Start the FastAPI development server:
```powershell
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Verify health endpoints:
- Liveness: `http://localhost:8000/health`
- Readiness (DB + Redis): `http://localhost:8000/api/v1/health`
- Swagger UI: `http://localhost:8000/docs`

---

## 4. Frontend Setup (Next.js)
```powershell
cd frontend
npm install
npm run dev
```
Open `http://localhost:3000`.
