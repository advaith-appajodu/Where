import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Place } from "./types";

const MAX_GOOGLE_CANDIDATES = 80;
const NEXT_PAGE_TOKEN_DELAY_MS = 1800;

/** Pick a single Nearby Search `type` from free-text user intent. */
export function googlePlaceTypeFromIntentText(intent: string): string {
  const t = intent.toLowerCase();
  if (/library|study|read|quiet|focus|learn|homework|exam|campus/.test(t)) return "library";
  if (/food|eat|meal|restaurant|lunch|dinner|brunch|hungry|dining|breakfast/.test(t)) return "restaurant";
  if (/work|laptop|wifi|cowork|meeting|email|calls|deadline/.test(t)) return "cafe";
  return "cafe";
}

interface FetchParams {
  lat: number;
  lng: number;
  radiusMeters: number;
  intent: string;
  apiKey: string;
}

export type GooglePlacesFetchResult =
  | { ok: true; places: Place[]; source: "google" | "demo" }
  | { ok: false; reason: "misconfigured" | "upstream"; status?: string; message?: string };

export async function fetchNearbyFromGoogle(p: FetchParams): Promise<GooglePlacesFetchResult> {
  const { lat, lng, radiusMeters, intent, apiKey } = p;
  if (!apiKey) {
    return { ok: true, places: loadDemoPlaces(), source: "demo" };
  }

  const type = googlePlaceTypeFromIntentText(intent);
  const radius = Math.min(50000, Math.max(1, Math.floor(radiusMeters)));
  const seen = new Set<string>();
  const places: Place[] = [];
  let pageToken: string | undefined;

  while (places.length < MAX_GOOGLE_CANDIDATES) {
    const page = await fetchNearbyPage({
      lat,
      lng,
      radiusMeters: radius,
      type,
      apiKey,
      pageToken,
    });
    if (!page.ok) {
      if (page.reason === "upstream") {
        return { ok: true, places: loadDemoPlaces(), source: "demo" };
      }
      return page;
    }

    for (const g of page.results) {
      const pid = typeof g.place_id === "string" ? g.place_id : null;
      if (pid && seen.has(pid)) continue;
      if (pid) seen.add(pid);
      places.push(googlePlaceToInternal(g));
      if (places.length >= MAX_GOOGLE_CANDIDATES) break;
    }

    if (!page.nextPageToken || page.results.length === 0) break;
    pageToken = page.nextPageToken;
    await sleep(NEXT_PAGE_TOKEN_DELAY_MS);
  }

  return { ok: true, places, source: "google" };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function googlePlaceToInternal(g: any): Place {
  const loc = g.geometry?.location || {};
  const types: string[] = g.types || [];
  const id = `g:${g.place_id || g.reference || g.id || Math.random()}`;
  const { noiseLevel, wifiQuality, seatingReliability } = heuristicFromTypes(types);

  return {
    id,
    name: g.name || "Place",
    types,
    lat: loc.lat,
    lon: loc.lng,
    address: typeof g.vicinity === "string" ? g.vicinity : typeof g.formatted_address === "string" ? g.formatted_address : undefined,
    businessStatus: typeof g.business_status === "string" ? g.business_status : undefined,
    isOpenNow: g.opening_hours && typeof g.opening_hours.open_now === "boolean" ? g.opening_hours.open_now : null,
    noiseLevel,
    wifiQuality,
    seatingReliability,
    avgCost: types.includes("meal_takeaway") ? 2 : types.includes("restaurant") ? 3 : 2,
    tags: inferTags(types),
    rating: g.rating,
    userRatingsTotal: g.user_ratings_total,
  };
}

async function fetchNearbyPage(args: {
  lat: number;
  lng: number;
  radiusMeters: number;
  type: string;
  apiKey: string;
  pageToken?: string;
}): Promise<
  | { ok: true; results: any[]; nextPageToken?: string }
  | { ok: false; reason: "misconfigured" | "upstream"; status?: string; message?: string }
> {
  const url = new URL("https://maps.googleapis.com/maps/api/place/nearbysearch/json");
  url.searchParams.set("location", `${args.lat},${args.lng}`);
  url.searchParams.set("radius", String(args.radiusMeters));
  url.searchParams.set("type", args.type);
  url.searchParams.set("key", args.apiKey);
  if (args.pageToken) url.searchParams.set("pagetoken", args.pageToken);

  // next_page_token can need a short propagation window.
  const attempts = args.pageToken ? 4 : 1;
  for (let i = 0; i < attempts; i += 1) {
    let res: Response;
    try {
      res = await fetch(url.toString(), { cache: "no-store" });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error("Places nearby fetch threw", message);
      return { ok: false, reason: "upstream", message };
    }
    if (!res.ok) {
      console.error("Places nearby HTTP", res.status);
      return { ok: false, reason: "upstream", message: `HTTP ${res.status}` };
    }
    const data = await res.json();
    if (data.status === "OK" || data.status === "ZERO_RESULTS") {
      return {
        ok: true,
        results: Array.isArray(data.results) ? data.results : [],
        nextPageToken: typeof data.next_page_token === "string" ? data.next_page_token : undefined,
      };
    }
    if (data.status === "INVALID_REQUEST" && args.pageToken && i < attempts - 1) {
      await sleep(NEXT_PAGE_TOKEN_DELAY_MS);
      continue;
    }
    console.error("Places nearby status", data.status, data.error_message || "");
    return { ok: false, reason: "upstream", status: data.status, message: data.error_message };
  }
  return { ok: false, reason: "upstream", message: "Failed to load paginated places." };
}

function loadDemoPlaces(): Place[] {
  try {
    const raw = readFileSync(join(process.cwd(), "data", "dummy-nearby.json"), "utf8");
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (place): place is Place =>
        Boolean(place) &&
        typeof place === "object" &&
        typeof (place as Place).id === "string" &&
        typeof (place as Place).name === "string" &&
        typeof (place as Place).lat === "number" &&
        typeof (place as Place).lon === "number"
    );
  } catch (error) {
    console.error("Failed to load demo places", error);
    return [];
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function heuristicFromTypes(types: string[]) {
  const t = new Set(types.map((x) => x.toLowerCase()));
  let noiseLevel = 0.55;
  let wifiQuality = 0.55;
  let seatingReliability = 0.65;
  if (t.has("library")) { noiseLevel = 0.2; wifiQuality = 0.55; seatingReliability = 0.9; }
  else if (t.has("cafe")) { noiseLevel = 0.55; wifiQuality = 0.78; seatingReliability = 0.62; }
  else if (t.has("restaurant")) { noiseLevel = 0.68; wifiQuality = 0.35; seatingReliability = 0.62; }
  return { noiseLevel, wifiQuality, seatingReliability };
}

function inferTags(types: string[]): string[] {
  const t = new Set(types.map((x) => x.toLowerCase()));
  const tags = ["food"];
  if (t.has("library") || t.has("university")) tags.push("study", "quiet");
  if (t.has("cafe")) tags.push("wifi", "work", "laptop");
  if (t.has("meal_takeaway")) tags.push("quick-bite");
  return tags;
}
