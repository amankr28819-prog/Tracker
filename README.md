# Tracker — Personal Study Tracker (Cloud Edition)

A completely account-free personal study-tracking cloud application built for Semester 4 preparation without AI-suggested topics or generated study plans. Open the site and start tracking immediately across devices via a single central **Neon PostgreSQL** database.

## Architecture

- **Frontend (Vercel):** React 18, TypeScript, Vite, Tailwind CSS, Lucide Icons, Recharts, PWA + offline sync queue
- **Backend (Render):** Python, FastAPI, Uvicorn (`ENVIRONMENT=production`)
- **Database:** **Neon PostgreSQL** in production (`DATABASE_URL`), SQLite for local development
- **Backups & Storage:** Automatic daily and manual verified JSON snapshots in PostgreSQL (+ optional S3/R2 bucket for Study Attachments), full CSV/JSON exports, and `"RESTORE"` / `"RESET"` confirmation guards

## Migrate Existing Local SQLite Data to Neon PostgreSQL

Inspect your local SQLite database (`backend/data/tracker.db`) without modifying it:

```powershell
cd backend
.\.venv\Scripts\python.exe -m app.migrate_sqlite_to_postgres --dry-run
```

Migrate and verify row counts, study duration sums, coins, journal entries, and historical summaries into Neon PostgreSQL:

```powershell
cd backend
.\.venv\Scripts\python.exe -m app.migrate_sqlite_to_postgres --sqlite-path data/tracker.db --postgres-url "postgresql://..."
```

## Local Development (Windows)

```powershell
# Backend
cd backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000

# Frontend
cd frontend
npm run dev
```

Open `http://localhost:5173` in your browser to go straight to the Tracker dashboard.
