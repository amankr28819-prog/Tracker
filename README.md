# Tracker — Personal Study Tracker (Private Cloud Edition)

A private, single-owner study-tracking cloud application built for Semester 4 preparation without AI-suggested topics or generated study plans. You decide what to study; Tracker provides checklists, real-time persistent stopwatches, automatic backlog rollover, daily history, coin rewards, journal reflections, and analytics synchronized across all devices via a single central PostgreSQL database.

## Tech Stack

- **Frontend (Vercel):** React 18, TypeScript, Vite, Tailwind CSS, Lucide Icons, Recharts, PWA shell
- **Backend (Render):** Python, FastAPI, Uvicorn
- **Database:** Managed PostgreSQL in production (`DATABASE_URL`), SQLite for local development
- **Security & Auth:** Single owner account (`owner_accounts` id=1), `scrypt` password hashing, `HttpOnly` DB-backed sessions, CSRF header validation (`X-CSRF-Token`), IP login rate limiting, public registration permanently disabled
- **Cloud Storage & Backups:** Automatic daily & manual verified JSON snapshots in PostgreSQL (+ optional S3/R2 bucket via `boto3`), plus full CSV/JSON export

## Setup Owner Credentials

Generate secure credentials locally (never commit passwords or `.env` files):

```powershell
cd backend
.\.venv\Scripts\python.exe -m app.setup_owner --hash-only --email "you@example.com" --username "Aman"
```

Copy the generated `OWNER_EMAIL`, `OWNER_PASSWORD_HASH`, and `SECRET_KEY` into your Render environment variables (or `backend/.env` locally).

## Migrate Existing Local SQLite Data to PostgreSQL

Inspect your local SQLite database (`backend/data/tracker.db`) without modifying it:

```powershell
cd backend
.\.venv\Scripts\python.exe -m app.migrate_sqlite_to_postgres --dry-run
```

Migrate and verify row counts, study duration sums, coins, journal entries, and historical summaries against PostgreSQL:

```powershell
cd backend
.\.venv\Scripts\python.exe -m app.migrate_sqlite_to_postgres --sqlite-path data/tracker.db --postgres-url "postgresql://..."
```

## Local Development (Windows)

```powershell
# Backend (configure backend/.env or run setup_owner once for local login)
cd backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000

# Frontend
cd frontend
npm run dev
```

Open `http://localhost:5173` in your browser.
