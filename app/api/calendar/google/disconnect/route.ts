import { NextResponse } from "next/server";
import { deleteGoogleCalendarTokens } from "@/lib/auth/db";
import { getSessionUser } from "@/lib/auth/session";

export async function POST() {
  const sessionUser = await getSessionUser();
  if (!sessionUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  deleteGoogleCalendarTokens(sessionUser.id);
  return NextResponse.json({ ok: true });
}
