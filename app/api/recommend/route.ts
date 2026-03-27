import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { kmToMeters } from "@/lib/geo";
import { recommendationSetGeographicSpreadKm } from "@/lib/ranker";
import { rankPlacesWithLlm } from "@/lib/llmRanker";
import { fetchNearbyFromGoogle } from "@/lib/placesGoogle";
import { getReusablePlaces, replaceRecommendationCache } from "@/lib/recommendCache";
import type { Energy, Place } from "@/lib/types";

function validateBody(body: Record<string, unknown>) {
  const err = (msg: string) => ({ ok: false as const, error: msg });
  const { minutesAvailable, intent, energyLevel, maxDistanceKm, userLat, userLng } = body;

  if (typeof minutesAvailable !== "number" || minutesAvailable < 5 || minutesAvailable > 600)
    return err("minutesAvailable must be a number between 5 and 600");
  const intentStr = typeof intent === "string" ? intent.trim() : "";
  if (!intentStr) return err("intent is required");
  if (intentStr.length > 500) return err("intent must be at most 500 characters");
  if (!["low", "medium", "high"].includes(energyLevel as string)) return err("energyLevel must be low, medium, or high");
  if (typeof maxDistanceKm !== "number" || maxDistanceKm <= 0 || maxDistanceKm > 50)
    return err("maxDistanceKm must be between 0 and 50");
  if (typeof userLat !== "number" || typeof userLng !== "number") return err("userLat and userLng must be numbers");
  if (userLat < -90 || userLat > 90 || userLng < -180 || userLng > 180) return err("Invalid coordinates");

  return {
    ok: true as const,
    value: {
      minutesAvailable: minutesAvailable as number,
      intent: intentStr,
      energyLevel: energyLevel as Energy,
      maxDistanceKm: maxDistanceKm as number,
      userLat: userLat as number,
      userLng: userLng as number,
      weather: typeof body.weather === "string" ? body.weather : undefined,
    },
  };
}

export async function POST(request: NextRequest) {
  try {
    const sessionUser = await getSessionUser();
    if (!sessionUser) {
      return NextResponse.json({ error: "Sign in required", errorCode: "AUTH_REQUIRED" }, { status: 401 });
    }

    const body = await request.json();
    const parsed = validateBody(body);
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

    const ctx = {
      minutesAvailable: parsed.value.minutesAvailable,
      intent: parsed.value.intent,
      energyLevel: parsed.value.energyLevel,
      maxDistanceKm: parsed.value.maxDistanceKm,
      userLat: parsed.value.userLat,
      userLng: parsed.value.userLng,
      weather: parsed.value.weather,
    };

    const cacheLookup = getReusablePlaces({
      userId: sessionUser.id,
      userLat: ctx.userLat,
      userLng: ctx.userLng,
      maxDistanceKm: ctx.maxDistanceKm,
      intent: ctx.intent,
    });

    let places = cacheLookup.kind === "hit" ? cacheLookup.places : null;
    let placesSource: "cache" | "google" | "demo" = cacheLookup.kind === "hit" ? "cache" : "demo";
    if (!places) {
      const apiKey = process.env.GOOGLE_PLACES_API_KEY;
      const radiusM = kmToMeters(ctx.maxDistanceKm);
      const googleResult = await fetchNearbyFromGoogle({
        lat: ctx.userLat,
        lng: ctx.userLng,
        radiusMeters: radiusM,
        intent: ctx.intent,
        apiKey: apiKey ?? "",
      });
      if (!googleResult.ok) {
        const errorCode = googleResult.reason === "misconfigured" ? "MISSING_PLACES_API_KEY" : "PLACES_UNAVAILABLE";
        console.error("Places fetch failed", {
          reason: googleResult.reason,
          status: googleResult.status,
          message: googleResult.message,
        });
        return NextResponse.json({ error: "Error, please try again later", errorCode }, { status: 503 });
      }
      placesSource = googleResult.source;
      places = googleResult.places.filter(isPlaceOpenForRanking);
      replaceRecommendationCache({
        userId: sessionUser.id,
        originLat: ctx.userLat,
        originLng: ctx.userLng,
        maxDistanceKm: ctx.maxDistanceKm,
        intentText: ctx.intent,
        places,
      });
    }

    const openCandidates = places.filter(isPlaceOpenForRanking).slice(0, 80);
    const { recommendations, usedFallback, fallbackReasonCount } = await rankPlacesWithLlm({
      candidates: openCandidates,
      ctx,
      limit: 10,
    });
    const recommendationSpreadKm = recommendationSetGeographicSpreadKm(recommendations);
    const avgIntentCosine =
      recommendations.length > 0
        ? Math.round(
            (recommendations.reduce((s, r) => s + (r.intentCosine ?? r.breakdown?.intent ?? 0), 0) / recommendations.length) * 1000
          ) / 1000
        : null;

    return NextResponse.json({
      context: { ...ctx, radiusMeters: kmToMeters(ctx.maxDistanceKm) },
      recommendations,
      meta: {
        sourceCount: openCandidates.length,
        googleUsed: placesSource === "google",
        cacheHit: cacheLookup.kind === "hit",
        llmFallback: usedFallback,
        fallbackReasonCount,
        recommendationSpreadKm,
        avgIntentCosine,
      },
    });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}

function isPlaceOpenForRanking(place: Place): boolean {
  const status = (place.businessStatus ?? "").toUpperCase();
  if (status === "CLOSED_TEMPORARILY" || status === "CLOSED_PERMANENTLY") return false;
  return place.isOpenNow !== false;
}
