interface MapboxFeature {
  center?: [number, number];
  place_name?: string;
}

interface MapboxGeocodeResponse {
  features?: MapboxFeature[];
}

export interface GeocodedLocation {
  lat: number;
  lng: number;
  placeName: string;
}

function getMapboxToken(): string | null {
  const serverToken = process.env.MAPBOX_ACCESS_TOKEN?.trim();
  if (serverToken) return serverToken;
  const publicToken = process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN?.trim();
  return publicToken || null;
}

export async function geocodeWithMapbox(query: string): Promise<GeocodedLocation | null> {
  const token = getMapboxToken();
  const trimmed = query.trim();
  if (!token || !trimmed) return null;

  const url = new URL(`https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(trimmed)}.json`);
  url.searchParams.set("access_token", token);
  url.searchParams.set("limit", "1");

  try {
    const res = await fetch(url.toString(), { cache: "no-store" });
    if (!res.ok) return null;
    const data = (await res.json()) as MapboxGeocodeResponse;
    const first = data.features?.[0];
    if (!first?.center || first.center.length < 2) return null;
    const [lng, lat] = first.center;
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    return {
      lat,
      lng,
      placeName: first.place_name?.trim() || trimmed,
    };
  } catch {
    return null;
  }
}
