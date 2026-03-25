/** Google Calendar "create event" template (no OAuth). Dates must be UTC `YYYYMMDDTHHmmssZ`. */

const MAX_DETAILS_CHARS = 1600;
const MAX_GUEST_EMAILS = 20;

export function normalizeGuestEmails(raw: string[] | undefined): string[] {
  if (!raw?.length) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const r of raw) {
    const e = r.trim().toLowerCase();
    if (!e || seen.has(e)) continue;
    seen.add(e);
    out.push(e);
    if (out.length >= MAX_GUEST_EMAILS) break;
  }
  return out;
}

function formatGoogleUtc(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  const h = String(date.getUTCHours()).padStart(2, "0");
  const min = String(date.getUTCMinutes()).padStart(2, "0");
  const s = String(date.getUTCSeconds()).padStart(2, "0");
  return `${y}${m}${d}T${h}${min}${s}Z`;
}

/** Parse `YYYY-MM-DDTHH:mm` from a datetime-local input as a local-time Date. */
export function parseDatetimeLocalValue(value: string): Date | null {
  const trimmed = value.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(trimmed);
  if (!match) return null;
  const y = Number(match[1]);
  const mo = Number(match[2]);
  const d = Number(match[3]);
  const h = Number(match[4]);
  const min = Number(match[5]);
  if (![y, mo, d, h, min].every(Number.isFinite)) return null;
  const date = new Date(y, mo - 1, d, h, min, 0, 0);
  if (date.getFullYear() !== y || date.getMonth() !== mo - 1 || date.getDate() !== d) return null;
  return date;
}

export interface BuildGoogleCalendarTemplateUrlOptions {
  title: string;
  start: Date;
  durationMinutes: number;
  location?: string;
  details?: string;
  /** Pre-filled guests on the compose screen (registered emails). */
  guestEmails?: string[];
}

export function buildGoogleCalendarTemplateUrl(options: BuildGoogleCalendarTemplateUrlOptions): string {
  const { title, start, durationMinutes, location, details, guestEmails } = options;
  const dur = Math.max(1, Math.floor(durationMinutes));
  const end = new Date(start.getTime() + dur * 60_000);
  const dates = `${formatGoogleUtc(start)}/${formatGoogleUtc(end)}`;
  let detailsTrimmed = details ?? "";
  if (detailsTrimmed.length > MAX_DETAILS_CHARS) {
    detailsTrimmed = `${detailsTrimmed.slice(0, MAX_DETAILS_CHARS - 1)}…`;
  }

  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: title,
    dates,
  });
  if (location) params.set("location", location);
  if (detailsTrimmed) params.set("details", detailsTrimmed);

  const guests = normalizeGuestEmails(guestEmails);
  if (guests.length > 0) {
    params.set("add", guests.join(","));
  }

  return `https://www.google.com/calendar/render?${params.toString()}`;
}
