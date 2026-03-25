import { NextResponse } from "next/server";
import {
  listAcceptedFriends,
  listPendingIncoming,
  listPendingOutgoing,
} from "@/lib/auth/db";
import { getSessionUser } from "@/lib/auth/session";

export async function GET() {
  const sessionUser = await getSessionUser();
  if (!sessionUser) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const uid = sessionUser.id;
  return NextResponse.json({
    accepted: listAcceptedFriends(uid),
    incoming: listPendingIncoming(uid),
    outgoing: listPendingOutgoing(uid),
  });
}
