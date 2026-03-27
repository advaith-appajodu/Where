/** Legacy profile keys for blending free-text intent in the ranker. */
export type Intent = "study" | "food" | "work";
export type Energy = "low" | "medium" | "high";

export interface Place {
  id: string;
  name: string;
  types?: string[];
  lat: number;
  lon: number;
  address?: string;
  businessStatus?: string;
  isOpenNow?: boolean | null;
  noiseLevel?: number;
  wifiQuality?: number;
  seatingReliability?: number;
  avgCost?: number;
  tags?: string[];
  rating?: number;
  userRatingsTotal?: number;
}

export interface QueryContext {
  minutesAvailable: number;
  /** User-described intent (free text). */
  intent: string;
  energyLevel: Energy;
  maxDistanceKm: number;
  userLat: number;
  userLng: number;
  weather?: string;
}

export interface Recommendation {
  placeId: string;
  name: string;
  lat: number;
  lon: number;
  types?: string[];
  score: number;
  distanceKm: number;
  etaMin: number;
  reasons: string[];
  intentCosine: number;
  breakdown: Record<string, number>;
  rank: number;
}
