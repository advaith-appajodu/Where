import { clearRecommendationCache, getRecommendationCache, upsertRecommendationCache } from "@/lib/auth/db";
import { distanceKm } from "@/lib/geo";
import type { Place } from "@/lib/types";

const LOCATION_CHANGE_THRESHOLD_KM = 0.2;

export type RecommendationCacheLookup =
  | { kind: "hit"; places: Place[] }
  | { kind: "miss"; reason: "empty" | "location_changed" | "distance_increased" | "intent_changed" | "invalid_cache" };

function parsePlaces(raw: string): Place[] | null {
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    return parsed.filter(
      (p): p is Place =>
        p &&
        typeof p === "object" &&
        typeof p.id === "string" &&
        typeof p.name === "string" &&
        typeof p.lat === "number" &&
        typeof p.lon === "number"
    );
  } catch {
    return null;
  }
}

export function getReusablePlaces(args: {
  userId: number;
  userLat: number;
  userLng: number;
  maxDistanceKm: number;
  intent: string;
}): RecommendationCacheLookup {
  const row = getRecommendationCache(args.userId);
  if (!row) return { kind: "miss", reason: "empty" };

  const movedKm = distanceKm(args.userLat, args.userLng, row.originLat, row.originLng);
  if (movedKm > LOCATION_CHANGE_THRESHOLD_KM) {
    clearRecommendationCache(args.userId);
    return { kind: "miss", reason: "location_changed" };
  }

  if (args.maxDistanceKm > row.maxDistanceKm + 1e-9) {
    clearRecommendationCache(args.userId);
    return { kind: "miss", reason: "distance_increased" };
  }

  const cachedIntent = row.intentText ?? "";
  if (args.intent !== cachedIntent) {
    clearRecommendationCache(args.userId);
    return { kind: "miss", reason: "intent_changed" };
  }

  const places = parsePlaces(row.placesJson);
  if (!places) {
    clearRecommendationCache(args.userId);
    return { kind: "miss", reason: "invalid_cache" };
  }

  return { kind: "hit", places };
}

export function replaceRecommendationCache(args: {
  userId: number;
  originLat: number;
  originLng: number;
  maxDistanceKm: number;
  intentText: string;
  places: Place[];
}): void {
  upsertRecommendationCache({
    userId: args.userId,
    originLat: args.originLat,
    originLng: args.originLng,
    maxDistanceKm: args.maxDistanceKm,
    intentText: args.intentText,
    placesJson: JSON.stringify(args.places),
  });
}
