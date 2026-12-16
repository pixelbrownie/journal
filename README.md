# INKZINE

A tactile, neo-brutalist digital journal deck built with vanilla HTML, CSS, and ES modules, backed by Supabase Auth & Postgres and deployed on Vercel.

**Live:** https://inkzine-journal.vercel.app

## Features

- **3D Swipeable Stack & Grid View** — Drag, flick, or arrow-key through layered zine covers with spring physics, die-cut stickers, and a flat grid toggle.
- **Two-Page Spread** — 3D book-opening transition into ruled or dotted paper spreads with section tabs, ink colors, built-in handwriting fonts, and custom `.ttf`/`.otf`/`.woff`/`.woff2` font uploads.
- **Persistence & Backups** — Syncs journals, pages, and uploaded fonts per user via Supabase Auth (Google OAuth & Email) and Postgres with Row-Level Security, plus one-click `.json` export.

## Structure

- `public/` — Frontend (`index.html`, `styles.css`, `app.js`, `deck.js`, `covers.js`, `journal.js`, `fonts.js`, `db.js`)
- `api/config.js` — Vercel serverless endpoint exposing `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`
- `local-server.mjs` — Optional local Node 24 + SQLite server (`data/journal.db`)

## Local Development

Requires Node.js 24+:

```bash
npm start
```

Open `http://127.0.0.1:3456`. Set `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` in the environment (or on Vercel) to enable cloud sync.
