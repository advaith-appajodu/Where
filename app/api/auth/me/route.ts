import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { getUserById } from "@/lib/auth/db";

export async function GET() {
  const sessionUser = await getSessionUser();
  if (!sessionUser) return NextResponse.json({ user: null });

  const row = getUserById(sessionUser.id);
  if (!row) return NextResponse.json({ user: null });

  return NextResponse.json({
    user: { id: row.id, email: row.email.toLowerCase(), username: row.username.toLowerCase() },
  });
}
