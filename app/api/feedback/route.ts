import { NextRequest, NextResponse } from "next/server";
import { appendFeedback } from "@/lib/feedback";
import { getSessionUser } from "@/lib/auth/session";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { placeId, contextSnapshot, rank } = body || {};
    if (!placeId || typeof placeId !== "string") {
      return NextResponse.json({ error: "placeId required" }, { status: 400 });
    }

    const user = await getSessionUser();

    appendFeedback({
      placeId,
      rank: typeof rank === "number" ? rank : undefined,
      contextSnapshot: contextSnapshot && typeof contextSnapshot === "object" ? contextSnapshot : undefined,
      userId: user?.id,
      username: user?.username,
      email: user?.email,
    });

    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Could not log feedback" }, { status: 500 });
  }
}
