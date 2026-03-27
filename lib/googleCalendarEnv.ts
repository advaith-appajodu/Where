/** Server-only OAuth config for Google Calendar read access. */

export const GOOGLE_CALENDAR_READONLY_SCOPE = "https://www.googleapis.com/auth/calendar.readonly";

export function getGoogleOAuthClientId(): string | null {
  const id = process.env.GOOGLE_OAUTH_CLIENT_ID?.trim();
  return id || null;
}

export function getGoogleOAuthClientSecret(): string | null {
  const s = process.env.GOOGLE_OAUTH_CLIENT_SECRET?.trim();
  return s || null;
}

export function getGoogleOAuthRedirectUri(): string {
  const explicit = process.env.GOOGLE_OAUTH_REDIRECT_URI?.trim();
  if (explicit) return explicit;
  return "http://localhost:3000/api/calendar/google/oauth/callback";
}

export function isGoogleCalendarOAuthConfigured(): boolean {
  return Boolean(getGoogleOAuthClientId() && getGoogleOAuthClientSecret());
}
