import type { Place } from "./types";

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

export async function fetchNearbyFromGoogle(p: FetchParams): Promise<Place[]> {
  const { lat, lng, radiusMeters, intent, apiKey } = p;
  if (!apiKey) return [];

  const type = googlePlaceTypeFromIntentText(intent);
  const url = new URL("https://maps.googleapis.com/maps/api/place/nearbysearch/json");
  url.searchParams.set("location", `${lat},${lng}`);
  url.searchParams.set("radius", String(Math.min(50000, Math.max(1, Math.floor(radiusMeters)))));
  url.searchParams.set("type", type);
  url.searchParams.set("key", apiKey);

  const res = await fetch(url.toString());
  if (!res.ok) {
    console.error("Places nearby HTTP", res.status);
    return [];
  }
  const data = await res.json();
  if (data.status !== "OK" && data.status !== "ZERO_RESULTS") {
    console.error("Places nearby status", data.status, data.error_message || "");
    return [];
  }
  return (data.results || []).map(googlePlaceToInternal);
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
    noiseLevel,
    wifiQuality,
    seatingReliability,
    avgCost: types.includes("meal_takeaway") ? 2 : types.includes("restaurant") ? 3 : 2,
    tags: inferTags(types),
    rating: g.rating,
    userRatingsTotal: g.user_ratings_total,
  };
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
