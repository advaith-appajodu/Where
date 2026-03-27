import { google } from "googleapis";
import type { calendar_v3 } from "googleapis";
import { deleteGoogleCalendarTokens, getGoogleCalendarRefreshToken } from "@/lib/auth/db";
import { calendarDayBoundsRfc3339 } from "@/lib/calendarDayBounds";
import {
  getGoogleOAuthClientId,
  getGoogleOAuthClientSecret,
  getGoogleOAuthRedirectUri,
} from "@/lib/googleCalendarEnv";

export interface CalendarEventDto {
  id: string;
  summary: string;
  location: string | null;
  htmlLink: string | null;
  /** RFC3339 or YYYY-MM-DD for all-day */
  start: string;
  end: string;
  allDay: boolean;
}

function mapEvent(e: calendar_v3.Schema$Event): CalendarEventDto | null {
  const id = e.id;
  if (!id) return null;
  const startDt = e.start?.dateTime;
  const startD = e.start?.date;
  const endDt = e.end?.dateTime;
  const endD = e.end?.date;
  const allDay = Boolean(startD && !startDt);
  const start = startDt ?? startD;
  const end = endDt ?? endD;
  if (!start || !end) return null;

  return {
    id,
    summary: e.summary?.trim() ? e.summary! : "(No title)",
    location: e.location?.trim() ? e.location.trim() : null,
    htmlLink: e.htmlLink ?? null,
    start,
    end,
    allDay,
  };
}

export type ListEventsResult =
  | { ok: true; connected: true; events: CalendarEventDto[] }
  | { ok: true; connected: false }
  | { ok: false; error: string; status?: number };

export async function listPrimaryCalendarEventsForDay(
  userId: number,
  dateStr: string,
  timeZone: string
): Promise<ListEventsResult> {
  const refresh = getGoogleCalendarRefreshToken(userId);
  if (!refresh) {
    return { ok: true, connected: false };
  }

  const bounds = calendarDayBoundsRfc3339(dateStr, timeZone);
  if (!bounds) {
    return { ok: false, error: "Invalid date or time zone", status: 400 };
  }

  const clientId = getGoogleOAuthClientId();
  const clientSecret = getGoogleOAuthClientSecret();
  const redirectUri = getGoogleOAuthRedirectUri();
  if (!clientId || !clientSecret) {
    return { ok: false, error: "Google Calendar is not configured on the server", status: 503 };
  }

  try {
    const oauth2Client = new google.auth.OAuth2(clientId, clientSecret, redirectUri);
    oauth2Client.setCredentials({ refresh_token: refresh });

    const calendar = google.calendar({ version: "v3", auth: oauth2Client });
    const res = await calendar.events.list({
      calendarId: "primary",
      timeMin: bounds.timeMin,
      timeMax: bounds.timeMax,
      singleEvents: true,
      orderBy: "startTime",
      maxResults: 250,
    });

    const items = res.data.items ?? [];
    const events: CalendarEventDto[] = [];
    for (const item of items) {
      const dto = mapEvent(item);
      if (dto) events.push(dto);
    }

    return { ok: true, connected: true, events };
  } catch (e: unknown) {
    const msg = e && typeof e === "object" && "message" in e ? String((e as { message: unknown }).message) : "Calendar request failed";
    if (/invalid_grant/i.test(msg)) {
      try {
        deleteGoogleCalendarTokens(userId);
      } catch {
        /* noop */
      }
      return { ok: false, error: "Google Calendar access expired. Connect again.", status: 401 };
    }
    return { ok: false, error: msg || "Could not load calendar events", status: 502 };
  }
}
