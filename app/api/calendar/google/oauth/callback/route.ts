import { NextRequest, NextResponse } from "next/server";
import { google } from "googleapis";
import { upsertGoogleCalendarRefreshToken } from "@/lib/auth/db";
import { getSessionSecret, getSessionUser } from "@/lib/auth/session";
import {
  getGoogleOAuthClientId,
  getGoogleOAuthClientSecret,
  getGoogleOAuthRedirectUri,
} from "@/lib/googleCalendarEnv";
import { CALENDAR_OAUTH_COOKIE_NAME, parseCalendarOAuthCookieValue } from "@/lib/googleCalendarOAuthState";

function scheduleUrl(request: NextRequest, query: string) {
  const u = new URL("/schedule", request.nextUrl.origin);
  u.search = query;
  return u.toString();
}

export async function GET(request: NextRequest) {
  const qp = request.nextUrl.searchParams;
  const googleError = qp.get("error");
  if (googleError === "access_denied") {
    const res = NextResponse.redirect(scheduleUrl(request, "error=access_denied"));
    res.cookies.delete(CALENDAR_OAUTH_COOKIE_NAME);
    return res;
  }
  if (googleError) {
    const res = NextResponse.redirect(scheduleUrl(request, `error=${encodeURIComponent(googleError)}`));
    res.cookies.delete(CALENDAR_OAUTH_COOKIE_NAME);
    return res;
  }

  const code = qp.get("code");
  const state = qp.get("state");
  const cookieRaw = request.cookies.get(CALENDAR_OAUTH_COOKIE_NAME)?.value;
  const parsed = parseCalendarOAuthCookieValue(cookieRaw, getSessionSecret());

  const fail = (reason: string) => {
    const res = NextResponse.redirect(scheduleUrl(request, `error=${reason}`));
    res.cookies.delete(CALENDAR_OAUTH_COOKIE_NAME);
    return res;
  };

  if (!code || !state || !parsed || parsed.state !== state) {
    return fail("invalid_state");
  }

  const sessionUser = await getSessionUser();
  if (!sessionUser || sessionUser.id !== parsed.userId) {
    return fail("session_expired");
  }

  const clientId = getGoogleOAuthClientId();
  const clientSecret = getGoogleOAuthClientSecret();
  const redirectUri = getGoogleOAuthRedirectUri();
  if (!clientId || !clientSecret) {
    return fail("not_configured");
  }

  try {
    const oauth2Client = new google.auth.OAuth2(clientId, clientSecret, redirectUri);
    const { tokens } = await oauth2Client.getToken(code);
    if (!tokens.refresh_token) {
      const res = NextResponse.redirect(scheduleUrl(request, "error=no_refresh_token"));
      res.cookies.delete(CALENDAR_OAUTH_COOKIE_NAME);
      return res;
    }
    upsertGoogleCalendarRefreshToken(sessionUser.id, tokens.refresh_token);
    const res = NextResponse.redirect(scheduleUrl(request, "connected=1"));
    res.cookies.delete(CALENDAR_OAUTH_COOKIE_NAME);
    return res;
  } catch (e) {
    console.error("Google OAuth token exchange", e);
    return fail("token_exchange");
  }
}
