import { DateTime } from "luxon";

/**
 * Inclusive start of local calendar day and exclusive end (next midnight) in UTC,
 * as RFC3339 strings for Google Calendar `timeMin` / `timeMax`.
 */
export function calendarDayBoundsRfc3339(dateStr: string, timeZone: string): { timeMin: string; timeMax: string } | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const zone = timeZone?.trim();
  if (!zone) return null;

  const start = DateTime.fromISO(`${dateStr}T00:00:00`, { zone });
  if (!start.isValid) return null;

  const timeMin = start.toUTC().toISO();
  const timeMax = start.plus({ days: 1 }).toUTC().toISO();
  if (!timeMin || !timeMax) return null;

  return { timeMin, timeMax };
}
