import { NextRequest, NextResponse } from "next/server";
import { buildGoogleCalendarTemplateUrl } from "@/lib/googleCalendarUrl";
import { getEmailsForVerifiedFriends } from "@/lib/auth/db";
import { getSessionUser } from "@/lib/auth/session";

export async function POST(request: NextRequest) {
  const sessionUser = await getSessionUser();
  if (!sessionUser) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await request.json();
    const title = String(body?.title ?? "").trim();
    const startIso = String(body?.startIso ?? "").trim();
    const durationMinutes = Number(body?.durationMinutes);
    const location = body?.location != null ? String(body.location) : undefined;
    const details = body?.details != null ? String(body.details) : undefined;
    const friendUserIds = Array.isArray(body?.friendUserIds) ? body.friendUserIds.map((x: unknown) => Number(x)) : [];

    if (!title) return NextResponse.json({ error: "title required" }, { status: 400 });
    const start = new Date(startIso);
    if (!Number.isFinite(start.getTime())) return NextResponse.json({ error: "Invalid startIso" }, { status: 400 });
    if (!Number.isFinite(durationMinutes) || durationMinutes < 1) {
      return NextResponse.json({ error: "durationMinutes required" }, { status: 400 });
    }

    const guestResult = getEmailsForVerifiedFriends(sessionUser.id, friendUserIds);
    if ("error" in guestResult) return NextResponse.json({ error: guestResult.error }, { status: 400 });

    const url = buildGoogleCalendarTemplateUrl({
      title,
      start,
      durationMinutes,
      location: location?.trim() || undefined,
      details: details?.trim() || undefined,
      guestEmails: guestResult.emails,
    });

    return NextResponse.json({ url });
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
}
