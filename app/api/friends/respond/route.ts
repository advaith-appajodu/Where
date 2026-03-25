import { NextRequest, NextResponse } from "next/server";
import { respondToFriendRequest } from "@/lib/auth/db";
import { getSessionUser } from "@/lib/auth/session";

export async function POST(request: NextRequest) {
  const sessionUser = await getSessionUser();
  if (!sessionUser) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await request.json();
    const fromUserId = Number(body?.fromUserId);
    const accept = Boolean(body?.accept);
    if (!Number.isInteger(fromUserId)) {
      return NextResponse.json({ error: "fromUserId required" }, { status: 400 });
    }

    const result = respondToFriendRequest(sessionUser.id, fromUserId, accept);
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
}
