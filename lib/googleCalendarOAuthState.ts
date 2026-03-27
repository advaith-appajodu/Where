import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const CALENDAR_OAUTH_COOKIE_NAME = "where_gcal_oauth";

const MAX_AGE_MS = 10 * 60 * 1000;

/** Signed cookie payload binding Google's `state` param to `userId`. */
export function createCalendarOAuthCookieValue(args: { userId: number; state: string; secret: string }): string {
  const exp = Date.now() + MAX_AGE_MS;
  const payload = JSON.stringify({ s: args.state, u: args.userId, exp });
  const p = Buffer.from(payload, "utf8").toString("base64url");
  const sig = createHmac("sha256", args.secret).update(p).digest("base64url");
  return `${p}.${sig}`;
}

export function parseCalendarOAuthCookieValue(
  value: string | undefined,
  secret: string
): { state: string; userId: number } | null {
  if (!value) return null;
  const parts = value.split(".");
  if (parts.length !== 2) return null;
  const [p, sig] = parts;
  const expected = createHmac("sha256", secret).update(p).digest("base64url");
  try {
    const sigBuf = Buffer.from(sig, "utf8");
    const expBuf = Buffer.from(expected, "utf8");
    if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) return null;
  } catch {
    return null;
  }
  try {
    const obj = JSON.parse(Buffer.from(p, "base64url").toString("utf8")) as { s: string; u: number; exp: number };
    if (typeof obj.exp !== "number" || obj.exp < Date.now()) return null;
    if (typeof obj.s !== "string" || typeof obj.u !== "number") return null;
    return { state: obj.s, userId: obj.u };
  } catch {
    return null;
  }
}

export function randomOAuthState(): string {
  return randomBytes(24).toString("base64url");
}
