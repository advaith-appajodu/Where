import { cookies } from "next/headers";
import { verifySession } from "./tokens";

const COOKIE_NAME = "where_session";

export function getSessionSecret(): string {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 16) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("SESSION_SECRET must be set (min 16 characters) in production");
    }
    return "dev-only-insecure-secret-min16chars!!";
  }
  return s;
}

export function sessionMaxAgeSec(): number {
  const raw = Number(process.env.SESSION_MAX_AGE_SEC);
  if (Number.isFinite(raw) && raw > 60) return Math.floor(raw);
  return 7 * 24 * 60 * 60;
}

export function cookieOptions(maxAgeSec: number) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    maxAge: maxAgeSec,
    path: "/",
  };
}

export async function getSessionUser(): Promise<{ id: number; email: string; username: string } | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(COOKIE_NAME)?.value;
    if (!token) return null;
    const secret = getSessionSecret();
    const payload = verifySession(token, secret);
    if (!payload) return null;
    return { id: payload.sub, email: payload.email, username: payload.username };
  } catch {
    return null;
  }
}

export { COOKIE_NAME };
