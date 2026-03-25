import { NextRequest, NextResponse } from "next/server";
import { kmToMeters } from "@/lib/geo";
import { rankPlaces, recommendationSetGeographicSpreadKm } from "@/lib/ranker";
import { loadSeedPlaces, mergePlaceLists } from "@/lib/places";
import { fetchNearbyFromGoogle } from "@/lib/placesGoogle";
import type { Energy } from "@/lib/types";

function validateBody(body: Record<string, unknown>) {
  const err = (msg: string) => ({ ok: false as const, error: msg });
  const { minutesAvailable, intent, energyLevel, maxDistanceKm, userLat, userLng, useGooglePlaces } = body;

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
      useGooglePlaces: Boolean(useGooglePlaces),
    },
  };
}

export async function POST(request: NextRequest) {
  try {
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

    const seed = loadSeedPlaces();
    let places = [...seed];

    const apiKey = process.env.GOOGLE_PLACES_API_KEY;
    if (parsed.value.useGooglePlaces && apiKey) {
      const radiusM = kmToMeters(ctx.maxDistanceKm);
      const googlePlaces = await fetchNearbyFromGoogle({
        lat: ctx.userLat,
        lng: ctx.userLng,
        radiusMeters: radiusM,
        intent: ctx.intent,
        apiKey,
      });
      places = mergePlaceLists(seed, googlePlaces);
    }

    const recommendations = rankPlaces(places, ctx, { limit: 10 });
    const recommendationSpreadKm = recommendationSetGeographicSpreadKm(recommendations);
    const avgIntentCosine =
      recommendations.length > 0
        ? Math.round(
            (recommendations.reduce((s, r) => s + (r.intentCosine ?? r.breakdown?.intent ?? 0), 0) /
              recommendations.length) *
              1000
          ) / 1000
        : null;

    return NextResponse.json({
      context: { ...ctx, radiusMeters: kmToMeters(ctx.maxDistanceKm) },
      recommendations,
      meta: {
        sourceCount: places.length,
        googleUsed: Boolean(parsed.value.useGooglePlaces && apiKey),
        recommendationSpreadKm,
        avgIntentCosine,
      },
    });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}
