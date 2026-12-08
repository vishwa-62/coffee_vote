# CoffeeVote — Coffee Rating Application

A polished, responsive coffee voting app built for the VirtualWorks Full Stack Development Internship. CoffeeVote lets a community vote for six classic coffee drinks, follows the live leaderboard, and keeps every vote in SQLite across page refreshes and server restarts.

![CoffeeVote application screenshot](screenshots/coffeevote-application.png)

## Project objectives

- Build a responsive single-page experience with a Flask JSON API.
- Persist votes in SQLite and make each concurrent increment atomic.
- Keep the menu, vote counts, rankings, and leaderboard synchronized with server data.
- Deliver an accessible, mobile-friendly coffee shop-inspired interface.

## Features

- Six locally illustrated coffee varieties with descriptions, rankings, and vote buttons.
- Independent POST request for every vote; rapid repeat votes are never disabled.
- Atomic, transactional SQLite increments with per-request connections, WAL journaling, and a 15-second busy timeout.
- Vote totals, individual vote shares, a live leaderboard, and a most-popular leader highlight.
- Safe client-side reconciliation for out-of-order vote responses; server refresh every 15 seconds.
- Responsive layouts, light/dark theme toggle, reduced-motion support, and accessible status notifications.
- Idempotent database initialization: inserts missing coffees without resetting existing counts.

## Technology stack

- Frontend: HTML5, CSS3, vanilla JavaScript, Fetch API
- Backend: Python 3 and Flask
- Database: SQLite
- Tests: Python `unittest`, Flask test client, and 100 concurrent requests

## System architecture

```text
Browser (HTML/CSS/JavaScript)
  ├── GET /items ────────────────┐
  └── POST /items/<id>/vote ─────┤
                                  v
                         Flask REST API
                                  |
                  request-scoped SQLite connection
                  BEGIN IMMEDIATE + atomic UPDATE
                                  |
                                  v
                         SQLite items table
```

The browser initially loads the menu and periodically synchronizes it. Each click sends its own vote request. The API returns the updated database row; the UI only accepts vote counts that do not move backwards when responses arrive out of order.

### GitHub Pages preview

The root `index.html` makes the app render on GitHub Pages, which cannot run Flask or SQLite. Its preview clearly identifies votes as browser-local and persists them in that browser's local storage. For shared votes backed by SQLite, run the Flask application using the instructions above or deploy the Flask backend to a Python host.

## Database schema

| Column | Type | Constraints |
| --- | --- | --- |
| `id` | INTEGER | Primary key, auto-increment |
| `name` | TEXT | Not null, unique |
| `votes` | INTEGER | Not null, default `0` |

The six named coffee rows are seeded with `INSERT OR IGNORE` during app initialization. Vote updates use the atomic statement `UPDATE items SET votes = votes + 1 WHERE id = ?` inside a transaction. The database is created at `instance/coffee_votes.db` by default; set `COFFEE_DATABASE` to select a different path.

## REST API

| Method | Path | Success response |
| --- | --- | --- |
| `GET` | `/` | Renders the CoffeeVote application |
| `GET` | `/items` | `200` JSON array, sorted by votes descending (ID ascending for ties) |
| `POST` | `/items/<id>/vote` | `200` JSON object with the updated item |

An unknown item ID returns `404` and `{"error":"Coffee item not found."}`.

## Installation and execution

From the project directory in PowerShell:

```powershell
py -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python app.py
```

Open [http://127.0.0.1:5000](http://127.0.0.1:5000). The database and its six coffee rows are initialized automatically.

To use a different persistent database:

```powershell
$env:COFFEE_DATABASE = "C:\path\to\coffee-votes.db"
python app.py
```

## Testing

With the dependencies installed, run:

```powershell
python -m unittest discover -s tests -v
```

The tests cover all six initial coffees and the homepage, the GitHub Pages entry point, exact vote increments, unknown IDs, 100 concurrent votes, persistence through app reinitialization, and descending leaderboard sorting. **Latest local test result:** 7 tests passed, including all 100 concurrent POST requests.

Responsive behavior was also checked in the integrated browser at 607px and 390px viewport widths; both layouts had no horizontal overflow. The theme toggle and live vote updates were also verified in-browser. To capture a replacement screenshot, run the app, open it in a browser at desktop size, and save a PNG as `screenshots/coffeevote-application.png`.

## Screenshot

The screenshot above is captured from the running local application and stored at `screenshots/coffeevote-application.png`.

## Internship task

**Program:** VirtualWorks Full Stack Development Internship  
**Project:** Coffee Rating Application  
**Purpose:** Demonstrate full-stack application development with a responsive frontend, Flask REST API, persistent SQLite storage, and concurrency-safe voting.
