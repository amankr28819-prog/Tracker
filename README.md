# Tracker — Personal Study Tracker

A personal study-tracking dashboard built for tracking Semester 4 holiday preparation without AI suggestions or auto-generated plans. You decide what to study; Tracker provides checklists, persistent real-time timers, automatic backlog rollover, daily history, and analytics.

## Tech Stack

- **Frontend:** React, TypeScript, Vite, Tailwind CSS, Lucide Icons, Recharts
- **Backend:** Python, FastAPI, SQLite (via `sqlite3` with `Asia/Kolkata` timezone handling)

## Features

- **Dashboard:** Personalized greeting, Semester 4 countdown, daily study target progress (`405m / 6h 45m` default), live timer totals, study streak, and daily notes.
- **DSA Tracker:** 4 daily New Question checklists + 1 daily Random Revision Topic (persisted per day, regenerable on demand), manual question metadata, and dedicated persistent DSA timer.
- **Deep Learning Tracker:** Two 45-minute daily sessions + manual progress log for the 84-video CampusX playlist.
- **Advanced ML, SQL & English Trackers:** Dedicated daily checklists and timers, including a 10-day SQL progress counter that automatically steps down after Day 10 unless overridden in Settings.
- **Real-Time Persistent Timers:** Timestamp-based `HH:MM:SS` timers saved in SQLite, surviving page refreshes and midnight transitions, with single-active-timer enforcement and confirmation before switching.
- **Focus Mode:** Distraction-free full-screen timer view.
- **Automatic Backlog:** Unfinished tasks roll over into Backlog without altering past historical records or inflating the new day's target.
- **Analytics, Calendar & History:** Lifetime totals, 7-day charts, clickable study calendar, immutable daily history snapshots, CSV/JSON export, and Dark/Light themes.

## Quick Start (Windows)

Run `start.bat` (or `.\start.ps1` in PowerShell) from the repository root, or start services manually:

```powershell
# Backend
cd backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000

# Frontend
cd frontend
npm run dev
```

Open `http://localhost:5173` in your browser.
