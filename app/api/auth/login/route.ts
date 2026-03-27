import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { findUserByIdentifier } from "@/lib/auth/db";
import { verifyPassword } from "@/lib/auth/password";
import { signSession } from "@/lib/auth/tokens";
import { validatePassword } from "@/lib/auth/validate";
import {
  getSessionSecret,
  sessionMaxAgeSec,
  cookieOptions,
  COOKIE_NAME,
  getSessionConfigError,
} from "@/lib/auth/session";

export async function POST(request: NextRequest) {
  try {
    const configError = getSessionConfigError();
    if (configError) {
      console.error(`[auth] login blocked: ${configError}`);
      return NextResponse.json({ error: "Authentication service is not configured correctly." }, { status: 503 });
    }

    const body = await request.json();
    const identifier = String(body?.identifier || "").trim();
    if (!identifier) return NextResponse.json({ error: "Email or username required" }, { status: 400 });

    const passParsed = validatePassword(body?.password);
    if (!passParsed.ok) return NextResponse.json({ error: passParsed.error }, { status: 400 });

    const row = findUserByIdentifier(identifier);
    if (!row || !verifyPassword(passParsed.value, row.password_hash)) {
      return NextResponse.json({ error: "Invalid credentials" }, { status: 401 });
    }

    const secret = getSessionSecret();
    const maxAge = sessionMaxAgeSec();
    const email = row.email.toLowerCase();
    const username = row.username.toLowerCase();
    const token = signSession({ sub: row.id, email, username }, secret, maxAge);

    const cookieStore = await cookies();
    cookieStore.set(COOKIE_NAME, token, cookieOptions(maxAge));

    return NextResponse.json({ user: { id: row.id, email, username } });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Login failed" }, { status: 500 });
  }
}
