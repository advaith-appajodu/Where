import { NextRequest, NextResponse } from "next/server";
import { google } from "googleapis";
import { getSessionSecret, getSessionUser } from "@/lib/auth/session";
import {
  GOOGLE_CALENDAR_READONLY_SCOPE,
  getGoogleOAuthClientId,
  getGoogleOAuthClientSecret,
  getGoogleOAuthRedirectUri,
  isGoogleCalendarOAuthConfigured,
} from "@/lib/googleCalendarEnv";
import {
  CALENDAR_OAUTH_COOKIE_NAME,
  createCalendarOAuthCookieValue,
  randomOAuthState,
} from "@/lib/googleCalendarOAuthState";

function scheduleUrl(request: NextRequest, query?: string) {
  const u = new URL("/schedule", request.nextUrl.origin);
  if (query) u.search = query;
  return u.toString();
}

export async function GET(request: NextRequest) {
  const sessionUser = await getSessionUser();
  if (!sessionUser) {
    return NextResponse.redirect(scheduleUrl(request, "error=session_expired"));
  }

  if (!isGoogleCalendarOAuthConfigured()) {
    return NextResponse.redirect(scheduleUrl(request, "error=not_configured"));
  }

  const clientId = getGoogleOAuthClientId()!;
  const clientSecret = getGoogleOAuthClientSecret()!;
  const redirectUri = getGoogleOAuthRedirectUri();

  const oauth2Client = new google.auth.OAuth2(clientId, clientSecret, redirectUri);
  const state = randomOAuthState();
  const secret = getSessionSecret();
  const cookieVal = createCalendarOAuthCookieValue({
    userId: sessionUser.id,
    state,
    secret,
  });

  const authUrl = oauth2Client.generateAuthUrl({
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: true,
    scope: [GOOGLE_CALENDAR_READONLY_SCOPE],
    state,
  });

  const res = NextResponse.redirect(authUrl);
  res.cookies.set(CALENDAR_OAUTH_COOKIE_NAME, cookieVal, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 600,
  });
  return res;
}
