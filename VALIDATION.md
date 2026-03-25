# Manual validation scenarios (MVP)

Run API tests: `cd server && npm test`

Then exercise the UI (`client` + `server` dev):

1. **Study + medium energy + 2 km** — Expect libraries and quiet cafes high; map pins numbered 1–10 match list order.
2. **Food + 20 minutes** — Quick-service tags should surface; distance bias visible in reasons.
3. **Work + high energy** — Cafes / coworking with higher `wifiQuality` should rank better in seed data.
4. **Max distance 0.5 km** — Fewer cards; all pins inside shaded circle.
5. **Card hover** — Map marker scales up; **marker click** scrolls list and selects card.
6. **Log choice** — Click “Log choice”; verify append line in `server/logs/feedback.jsonl`.
7. **Google Places** (optional) — Set `GOOGLE_PLACES_API_KEY`, toggle checkbox; verify `meta.googleUsed: true` in network response.

Tuning: edit demo POIs in `server/data/dummy-nearby.json`; adjust weights in `server/src/ranker.js` (`WEIGHTS`). For the map, set `VITE_MAPBOX_ACCESS_TOKEN` in `client/.env`.
