# Edit Arena

A web platform where video editors join timed, themed challenge rooms, submit an edit before the deadline, and vote on each other's work. Built solo as a full-stack learning project — **actively in development.**

---

## The idea

Editors enter a room with a theme (e.g. "Jugg," "Pop"), get a fixed window to create and export their edit, and upload it before the clock runs out. Once submissions are in, people vote gold / silver / bronze, and the weighted scores rank the room. Think competitive editing, structured as timed battles.

## Tech stack

| Layer | Tech |
|---|---|
| Backend | Node.js + Express |
| Database | Supabase (cloud-hosted PostgreSQL) |
| Object storage | Cloudflare R2 (via the AWS S3 API) |
| Frontend | Static HTML/CSS/JS served from `public/` |

## Architecture highlight — direct-to-storage uploads

Large video files never pass through the Express server. Instead:

1. The browser sends a lightweight JSON request to the server.
2. The server checks the room's deadline, then uses its private credentials to request a temporary **presigned URL** from Cloudflare R2.
3. The server returns that URL to the browser.
4. The browser uploads the video **directly to R2** via an HTTP `PUT`, bypassing the server's memory, CPU, and bandwidth entirely.

This keeps the server lightweight no matter how large the uploads get, and keeps the storage credentials server-side only.

---

## Status

This is a work in progress. Here's the honest state of it:

### Working
- **Create & list challenge rooms** — stored as PostgreSQL rows via Supabase.
- **Server-enforced deadlines** — uploads are rejected after a room closes; enforced on the server, not in the browser.
- **Direct-to-R2 uploads** — the presigned-URL flow described above.
- **Submission retrieval** — an endpoint returns all submissions for a given room.
- **Ranked vote recording** — gold / silver / bronze votes are written to a `user_votes` table.

### In progress
- **Vote tallying & anti-cheat** — weighted gold/silver/bronze scoring and a database-level constraint to block duplicate votes (being finalized).
- **Frontend wiring** — displaying submissions, video playback, and a voting UI.

### Roadmap
- Authentication (currently a hardcoded test user; votes are tracked by IP as a pre-auth stand-in).
- A global leaderboard aggregating results across rooms.
- Content moderation for uploads.

---

## API

| Method | Route | Purpose |
|---|---|---|
| `GET` | `/api/challenges` | List all rooms |
| `POST` | `/api/challenges` | Create a room (with a deadline) |
| `GET` | `/api/challenges/:id/submissions` | List submissions in a room |
| `POST` | `/api/generate-upload-url` | Check deadline, return a presigned R2 upload URL |
| `POST` | `/api/vote` | Record a ranked (gold/silver/bronze) vote |
| `GET` | `/api/challenges/:id/results` | Tally votes into a ranked result *(in progress)* |

---

## Running locally

**Prerequisites:** Node.js (v18+), a Supabase project, and a Cloudflare R2 bucket.

**1. Clone and install**
```bash
git clone https://github.com/NickPrevaj/edit-arena.git
cd edit-arena
npm install
```

**2. Create a `.env` file** in the project root with your own credentials:
```
SUPABASE_URL=your-supabase-url
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
R2_ACCOUNT_ID=your-cloudflare-account-id
R2_ACCESS_KEY_ID=your-r2-access-key
R2_SECRET_ACCESS_KEY=your-r2-secret-key
R2_BUCKET=your-bucket-name
```
> `.env` is gitignored and must never be committed — it holds full-access credentials. Match the variable names above to the ones used in `server.js`.

**3. Run the server**
```bash
node server.js
```
The server starts on `http://localhost:3000`.

**4. Quick test**
```bash
curl http://localhost:3000/api/challenges
```

> **Browser uploads** require CORS configured on the R2 bucket (allowed origin `http://localhost:3000`, methods `PUT` and `GET`).

---

## Project structure

```
edit-arena/
├── server.js          # Express backend — all API endpoints
├── public/            # Frontend served to the browser
│   ├── index.html     # Arena page (rooms, upload)
│   ├── app.js         # Frontend logic
│   └── landing.html   # CRT-style landing sequence
├── package.json       # Dependencies
└── .gitignore         # Excludes .env and node_modules
```

## About

A solo project by a Computer Engineering student, built to learn full-stack development end to end — backend APIs, a relational database, cloud object storage, and the frontend that ties them together. The CRT landing sequence was produced in DaVinci Resolve. It's unfinished by design: I'm building it piece by piece so I understand every part rather than just shipping it.
