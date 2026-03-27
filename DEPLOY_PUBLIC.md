# Deploy Where Publicly (Render + SQLite Disk)

This guide deploys the app publicly while keeping the current SQLite-backed auth/cache.

## 1) Create the Render service

1. Push this repo to GitHub.
2. In Render, create a **Blueprint** from the repo.
3. Render will detect `render.yaml` and create:
   - one web service (`where-app`)
   - one persistent disk mounted at `/var/data`
4. Confirm `AUTH_DB_PATH` is set to:
   - `/var/data/auth.sqlite`

## 2) Fill required production environment variables

Set these in the Render dashboard:

- `SESSION_SECRET` (long random secret)
- `NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN`
- `GOOGLE_PLACES_API_KEY`
- `ANTHROPIC_API_KEY`
- optional `ANTHROPIC_MODEL`
- `GOOGLE_OAUTH_CLIENT_ID`
- `GOOGLE_OAUTH_CLIENT_SECRET`
- `GOOGLE_OAUTH_REDIRECT_URI` (must match production callback URL exactly)

Optional:

- `SESSION_MAX_AGE_SEC`
- `NEXT_PUBLIC_UBER_CLIENT_ID`

## 3) Domain + HTTPS

1. Add your custom domain in Render.
2. Point DNS records to Render as instructed in their UI.
3. Wait for TLS to become active.
4. Use your final `https://...` URL everywhere below.

## 4) Google OAuth production setup

In Google Cloud Console (OAuth client):

1. Add the production redirect URI:
   - `https://<your-domain>/api/calendar/google/oauth/callback`
2. Save and wait for propagation.
3. Set `GOOGLE_OAUTH_REDIRECT_URI` in Render to the same URI.

## 5) Verify persistence (SQLite on mounted disk)

1. Register a new account on the live site.
2. Restart the Render service.
3. Log in again with the same account.
4. If login still works, DB persistence is correct.

## 6) Verify core live flows

- Recommendations:
  - run a query and confirm `/api/recommend` succeeds
  - confirm Claude reasons appear when available
- Auth:
  - register, login, logout
- Calendar:
  - connect Google Calendar
  - fetch events
  - disconnect integration

## 7) Operational checks

- Watch logs for:
  - `POST /api/recommend` failures
  - Places upstream failures
  - Claude fallback usage (`meta.llmFallback`)
- Enable budget/usage alerts in:
  - Google Cloud (Places + Calendar)
  - Anthropic
- Rotate `SESSION_SECRET` and API keys on a scheduled cadence.

## 8) Auth troubleshooting (production)

If sign in and registration both fail at once, check these first:

- `SESSION_SECRET` exists and is at least 16 characters.
- `AUTH_DB_PATH` points to `/var/data/auth.sqlite` and the disk is mounted.
- Recent deploy logs do not include auth config or SQLite initialization errors.

Common symptoms:

- `Authentication service is not configured correctly.` from auth APIs:
  - missing/short `SESSION_SECRET` in production.
- `Could not register` with 500:
  - SQLite path or permissions issue, or disk not mounted.
- Existing users disappear after restart:
  - auth DB is on ephemeral storage instead of `/var/data`.
