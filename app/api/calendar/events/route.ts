import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { isGoogleCalendarOAuthConfigured } from "@/lib/googleCalendarEnv";
import { listPrimaryCalendarEventsForDay } from "@/lib/googleCalendarEvents";
import { geocodeWithMapbox } from "@/lib/mapboxGeocoding";

interface EventMapLocation {
  lat: number;
  lng: number;
  label: string;
}

interface EventWithMapLocation {
  id: string;
  summary: string;
  location: string | null;
  htmlLink: string | null;
  start: string;
  end: string;
  allDay: boolean;
  mapLocation: EventMapLocation | null;
}

export async function GET(request: NextRequest) {
  const sessionUser = await getSessionUser();
  if (!sessionUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isGoogleCalendarOAuthConfigured()) {
    return NextResponse.json(
      { configured: false, error: "Google Calendar is not configured on the server." },
      { status: 503 }
    );
  }

  const date = request.nextUrl.searchParams.get("date");
  const timeZone = request.nextUrl.searchParams.get("timeZone");
  if (!date || !timeZone?.trim()) {
    return NextResponse.json({ error: "date and timeZone are required" }, { status: 400 });
  }

  const result = await listPrimaryCalendarEventsForDay(sessionUser.id, date, timeZone);

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status ?? 500 });
  }

  if (result.connected === false) {
    return NextResponse.json({ connected: false, events: [] });
  }

  const cache = new Map<string, EventMapLocation | null>();
  const eventsWithMap: EventWithMapLocation[] = [];
  for (const ev of result.events) {
    const key = ev.location?.trim().toLowerCase() || "";
    let mapped: EventMapLocation | null = null;
    if (key) {
      if (cache.has(key)) {
        mapped = cache.get(key) ?? null;
      } else {
        const geo = await geocodeWithMapbox(ev.location!);
        mapped = geo ? { lat: geo.lat, lng: geo.lng, label: geo.placeName } : null;
        cache.set(key, mapped);
      }
    }
    eventsWithMap.push({ ...ev, mapLocation: mapped });
  }

  return NextResponse.json({ connected: true, events: eventsWithMap });
}
