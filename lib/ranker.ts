import { distanceKm } from "./geo";
import type { Place, QueryContext, Recommendation, Intent, Energy } from "./types";

export const VECTOR_DIMS = ["quiet", "studyCulture", "food", "quickMeal", "workLaptop", "seating"] as const;

const INTENT_PROFILES: Record<Intent, Record<string, number>> = {
  study: { quiet: 0.88, studyCulture: 0.95, food: 0.06, quickMeal: 0.04, workLaptop: 0.22, seating: 0.78 },
  food: { quiet: 0.12, studyCulture: 0.05, food: 0.94, quickMeal: 0.48, workLaptop: 0.1, seating: 0.38 },
  work: { quiet: 0.32, studyCulture: 0.18, food: 0.15, quickMeal: 0.1, workLaptop: 0.96, seating: 0.52 },
};

function clamp01(x: number): number {
  return Math.max(0, Math.min(1, x));
}

function dimsToArray(obj: Record<string, number>): number[] {
  return VECTOR_DIMS.map((d) => clamp01(obj[d] ?? 0));
}

export function l2Normalize(v: number[]): { norm: number[]; len: number } {
  const sumSq = v.reduce((s, x) => s + x * x, 0);
  const len = Math.sqrt(sumSq);
  if (len < 1e-9) return { norm: VECTOR_DIMS.map(() => 0), len: 0 };
  return { norm: v.map((x) => x / len), len };
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length) return 0;
  const na = l2Normalize(a);
  const nb = l2Normalize(b);
  if (na.len === 0 || nb.len === 0) return 0;
  let dot = 0;
  for (let i = 0; i < a.length; i++) dot += na.norm[i] * nb.norm[i];
  return clamp01(dot);
}

export function intentVectorRaw(intent: Intent): number[] {
  const profile = INTENT_PROFILES[intent] || INTENT_PROFILES.study;
  return dimsToArray(profile);
}

const STUDY_KEYS = ["study", "focus", "read", "library", "quiet", "exam", "homework", "learn", "campus"];
const FOOD_KEYS = ["food", "eat", "meal", "lunch", "dinner", "brunch", "restaurant", "cafe", "coffee", "snack", "hungry", "bite", "dining"];
const WORK_KEYS = ["work", "laptop", "wifi", "meeting", "cowork", "email", "calls", "deadline"];

function keywordBlendWeights(text: string): { study: number; food: number; work: number } {
  const t = text.toLowerCase();
  const count = (keys: string[]) => keys.reduce((s, k) => s + (t.includes(k) ? 1 : 0), 0);
  let study = count(STUDY_KEYS);
  let food = count(FOOD_KEYS);
  let work = count(WORK_KEYS);
  const sum = study + food + work;
  if (sum === 0) return { study: 1 / 3, food: 1 / 3, work: 1 / 3 };
  return { study: study / sum, food: food / sum, work: work / sum };
}

/** Maps free-text intent to a weighted blend of built-in profiles for similarity scoring. */
export function intentVectorFromFreeText(text: string): number[] {
  const w = keywordBlendWeights(text);
  const vS = intentVectorRaw("study");
  const vF = intentVectorRaw("food");
  const vW = intentVectorRaw("work");
  return VECTOR_DIMS.map((_, i) => w.study * vS[i] + w.food * vF[i] + w.work * vW[i]);
}

function intentTextSuggestsStudy(t: string): boolean {
  return keywordBlendWeights(t).study >= 0.45 || /study|focus|read|library|quiet|learn|homework|exam/i.test(t);
}

function intentTextSuggestsFood(t: string): boolean {
  return keywordBlendWeights(t).food >= 0.45 || /food|eat|meal|lunch|dinner|restaurant|cafe|coffee|snack|hungry|dining|brunch|bite/i.test(t);
}

function intentTextSuggestsWork(t: string): boolean {
  return keywordBlendWeights(t).work >= 0.45 || /work|laptop|wifi|cowork|meeting/i.test(t);
}

export function placeFeatureVector(place: Place): Record<string, number> {
  const tags = new Set((place.tags || []).map((t) => t.toLowerCase()));
  const types = new Set((place.types || []).map((t) => t.toLowerCase()));

  const noise = place.noiseLevel ?? 0.5;
  const quiet = clamp01(1 - noise);

  let studyCulture = 0;
  if (types.has("library")) studyCulture += 0.55;
  if (types.has("book_store")) studyCulture += 0.35;
  if (types.has("university")) studyCulture += 0.4;
  for (const t of ["study", "focus", "reading"]) {
    if (tags.has(t)) studyCulture += 0.18;
  }
  if (tags.has("quiet")) studyCulture += 0.12;
  studyCulture = clamp01(studyCulture);

  let food = 0;
  if (types.has("restaurant")) food += 0.42;
  if (types.has("cafe")) food += 0.38;
  if (types.has("bakery")) food += 0.32;
  if (types.has("meal_takeaway")) food += 0.35;
  if (tags.has("food")) food += 0.28;
  food = clamp01(food);

  let quickMeal = 0;
  if (types.has("meal_takeaway")) quickMeal += 0.55;
  for (const t of ["quick-bite", "quick", "takeout", "grab"]) {
    if ([...tags].some((tag) => tag.includes(t))) quickMeal += 0.25;
  }
  quickMeal = clamp01(quickMeal);

  let workLaptop = clamp01((place.wifiQuality ?? 0.5) * 0.55);
  if (types.has("cafe")) workLaptop += 0.22;
  if (types.has("establishment")) workLaptop += 0.12;
  for (const t of ["laptop", "cowork", "work", "wifi"]) {
    if (tags.has(t)) workLaptop += 0.15;
  }
  workLaptop = clamp01(workLaptop);

  const seating = clamp01(place.seatingReliability ?? 0.5);

  return { quiet, studyCulture, food, quickMeal, workLaptop, seating };
}

export function intentFit(place: Place, intentText: string): number {
  const pVec = dimsToArray(placeFeatureVector(place));
  const iVec = intentVectorFromFreeText(intentText);
  return cosineSimilarity(pVec, iVec);
}

export function meanPairwiseDistanceKm(points: { lat: number; lon: number }[]): number | null {
  const n = points.length;
  if (n < 2) return null;
  let sum = 0;
  let count = 0;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      sum += distanceKm(points[i].lat, points[i].lon, points[j].lat, points[j].lon);
      count++;
    }
  }
  if (count === 0) return null;
  return Math.round((sum / count) * 1000) / 1000;
}

export function recommendationSetGeographicSpreadKm(recommendations: Recommendation[]): number | null {
  const pts = recommendations.map((r) => ({ lat: r.lat, lon: r.lon }));
  return meanPairwiseDistanceKm(pts);
}

export function timeFit(minutesAvailable: number, intentText: string, place: Place): number {
  if (minutesAvailable <= 25 && intentTextSuggestsFood(intentText)) {
    const quick = (place.tags || []).some((t) => /quick|takeout|grab/i.test(t));
    const pv = placeFeatureVector(place);
    const quickSignal = Math.max(quick ? 1 : 0, pv.quickMeal);
    return quickSignal >= 0.45 ? 1 : 0.45;
  }
  if (minutesAvailable >= 90 && intentTextSuggestsStudy(intentText)) {
    const goodSeat = (place.seatingReliability ?? 0.6) > 0.55;
    return goodSeat ? 1 : 0.55;
  }
  return 0.75;
}

export function energyFit(energy: Energy, place: Place): number {
  const noise = place.noiseLevel ?? 0.5;
  if (energy === "low") {
    return 0.35 * (1 - noise) + 0.25 * (place.seatingReliability ?? 0.5);
  }
  if (energy === "high") {
    return 0.4 + 0.35 * noise + 0.15 * (place.avgCost != null ? 1 / place.avgCost : 0.25);
  }
  return 0.55 * (1 - noise * 0.6) + 0.25 * (place.seatingReliability ?? 0.5);
}

export function distanceFitScore(dKm: number, maxKm: number): number {
  if (maxKm <= 0) return 0;
  const t = 1 - Math.min(1, dKm / maxKm);
  return Math.max(0, t);
}

const WEIGHTS = { intent: 0.38, time: 0.14, energy: 0.18, distance: 0.22, rating: 0.08 };

export function scorePlace(place: Place, ctx: QueryContext): Recommendation {
  const d = distanceKm(ctx.userLat, ctx.userLng, place.lat, place.lon);
  const i = intentFit(place, ctx.intent);
  const t = timeFit(ctx.minutesAvailable, ctx.intent, place);
  const e = energyFit(ctx.energyLevel, place);
  const dist = distanceFitScore(d, ctx.maxDistanceKm);
  const ratingN = place.rating != null ? Math.min(1, place.rating / 5) : 0.45;

  const raw =
    WEIGHTS.intent * i + WEIGHTS.time * t + WEIGHTS.energy * e + WEIGHTS.distance * dist + WEIGHTS.rating * ratingN;

  const reasons: string[] = [];
  const feat = placeFeatureVector(place);
  if (i >= 0.52) {
    reasons.push(`Strong match for "${ctx.intent}" (${Math.round(i * 100)}% feature fit)`);
  } else if (i >= 0.38) {
    reasons.push(`Decent match for "${ctx.intent}" (${Math.round(i * 100)}% feature fit)`);
  }
  if (dist >= 0.65) reasons.push("Within easy reach");
  else if (dist >= 0.35) reasons.push("Doable distance");
  if (intentTextSuggestsStudy(ctx.intent) && feat.quiet >= 0.55) reasons.push("Usually quieter");
  if (intentTextSuggestsWork(ctx.intent) && feat.workLaptop >= 0.55) reasons.push("Good for laptop work");
  if (ctx.minutesAvailable <= 25 && intentTextSuggestsFood(ctx.intent)) reasons.push("Matches a short time window");
  if (reasons.length === 0) reasons.push("Balanced option for right now");

  const etaMin = Math.round((d / 30) * 60);

  return {
    placeId: place.id,
    name: place.name,
    lat: place.lat,
    lon: place.lon,
    types: place.types,
    score: Math.round(raw * 1000) / 1000,
    distanceKm: Math.round(d * 1000) / 1000,
    etaMin,
    reasons,
    intentCosine: Math.round(i * 1000) / 1000,
    breakdown: { intent: i, intentCosine: i, time: t, energy: e, distance: dist, rating: ratingN },
    rank: 0,
  };
}

export function rankPlaces(places: Place[], ctx: QueryContext, opts: { limit?: number } = {}): Recommendation[] {
  const limit = opts.limit ?? 10;
  const maxD = ctx.maxDistanceKm;

  return places
    .map((p) => ({ place: p, d: distanceKm(ctx.userLat, ctx.userLng, p.lat, p.lon) }))
    .filter(({ d }) => d <= maxD + 1e-6)
    .map(({ place }) => scorePlace(place, ctx))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((r, idx) => ({ ...r, rank: idx + 1 }));
}
