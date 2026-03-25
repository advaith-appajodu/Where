import { NextRequest, NextResponse } from "next/server";
import { createFriendRequest, findUserIdByUsername } from "@/lib/auth/db";
import { getSessionUser } from "@/lib/auth/session";

export async function POST(request: NextRequest) {
  const sessionUser = await getSessionUser();
  if (!sessionUser) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await request.json();
    const username = String(body?.username ?? "").trim();
    if (!username) return NextResponse.json({ error: "Username required" }, { status: 400 });

    const toId = findUserIdByUsername(username);
    if (!toId) return NextResponse.json({ error: "No user with that username." }, { status: 400 });

    const result = createFriendRequest(sessionUser.id, toId);
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
}
