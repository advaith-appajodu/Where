# Where — "Where should I go right now?"

> The project folder is named `Where` (no `?`) because Next.js / webpack treats `?` in file paths as a query string separator.

Quick inputs, ranked nearby places with short rationale, map + side cards.

## Tech stack

- **Next.js 15** (App Router) — TypeScript, React 19
- **Tailwind CSS v4** — utility-first styling
- **Mapbox GL** (`react-map-gl`) — interactive map with markers
- **SQLite** (`better-sqlite3`) — user auth storage
- **Custom JWT cookies** — session management

## Run locally

```bash
npm install
npm run dev
```

Open **http://localhost:3000**.

## Deploy publicly

Use the production deployment runbook:

- `DEPLOY_PUBLIC.md` (Render + persistent SQLite disk)

## Environment

Copy `.env.example` to `.env.local` and fill in values:

| Variable | Description |
|----------|-------------|
| `NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN` | [Mapbox](https://account.mapbox.com/access-tokens/) public token for map display. |
| `GOOGLE_PLACES_API_KEY` | Required. Enables live Nearby Search candidate retrieval. |
| `ANTHROPIC_API_KEY` | Required for Claude reranking from the backend. |
| `ANTHROPIC_MODEL` | Optional Claude model override (default in code: `claude-3-5-sonnet-latest`). |
| `SESSION_SECRET` | Required for auth cookies (min 16 chars; use a strong value in production). |
| `SESSION_MAX_AGE_SEC` | Optional. Session lifetime in seconds (default 7 days). |
| `AUTH_DB_PATH` | Optional. SQLite file for users (default `data/auth.sqlite`). |

## Claude setup checklist (outside code)

### Local development

- Create an Anthropic account and generate an API key.
- Add to `.env.local`:
  - `ANTHROPIC_API_KEY=...`
  - optional `ANTHROPIC_MODEL=claude-3-5-sonnet-latest`
- Ensure billing is enabled for your Anthropic project.
- Restart `npm run dev` after env changes.

### Production deployment

- Add `ANTHROPIC_API_KEY` (and optional `ANTHROPIC_MODEL`) to your host's secret manager.
- Keep the key server-only (never expose in client bundles or `NEXT_PUBLIC_` vars).
- Configure cost/usage alerts in Anthropic console.
- Ensure outbound network policy allows Anthropic API requests.
- Set request timeouts/retries appropriate for your platform.

### Operational checks

- Monitor recommendation endpoint latency and error rates.
- Track reranker fallback usage (`meta.llmFallback`).
- Track JSON validation failures from Claude responses.
- Maintain a key rotation runbook for `ANTHROPIC_API_KEY`.

## Features

- **Inputs:** minutes available, intent (`study` | `food` | `work`), energy (`low` | `medium` | `high`), max distance (km), user location.
- **Output:** Top 10 recommendations with scores, reasons, distance; map shows shaded radius and numbered markers synced to the list.
- **Data:** Real Pier 39 / Fisherman's Wharf demo POIs in `data/dummy-nearby.json`. Optional Google Places when `GOOGLE_PLACES_API_KEY` is set.
- **Auth:** Register / login / logout with httpOnly JWT cookie (`where_session`).
- **Feedback:** `POST /api/feedback` logs choices for future personalization (append-only JSONL).
- **Map interaction:** Click to drop red pins. Select cards to focus markers.

## API routes

| Method | Path | Purpose |
|--------|------|---------|
| `POST` | `/api/recommend` | Rank places for the user |
| `POST` | `/api/feedback` | Log a choice |
| `POST` | `/api/auth/register` | Create account |
| `POST` | `/api/auth/login` | Sign in |
| `POST` | `/api/auth/logout` | Sign out |
| `GET` | `/api/auth/me` | Current session |

## Ranking

- Each intent is an L2-normalized weight vector over axes: `quiet`, `studyCulture`, `food`, `quickMeal`, `workLaptop`, `seating`.
- Intent fit = cosine similarity between intent vector and place feature vector.
- Final score = weighted sum of intent (0.38), time (0.14), energy (0.18), distance (0.22), rating (0.08).

## Scripts

- `npm run dev` — development server
- `npm run build` — production build
- `npm start` — start production server
