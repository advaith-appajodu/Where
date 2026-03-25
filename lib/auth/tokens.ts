import { createHmac, timingSafeEqual } from "node:crypto";

interface SessionPayload {
  sub: number;
  email: string;
  username: string;
  iat: number;
  exp: number;
}

export function signSession(
  payload: { sub: number; email: string; username: string },
  secret: string,
  maxAgeSec: number
): string {
  const header = { alg: "HS256", typ: "JWT" };
  const now = Math.floor(Date.now() / 1000);
  const body = { sub: payload.sub, email: payload.email, username: payload.username, iat: now, exp: now + maxAgeSec };
  const h = Buffer.from(JSON.stringify(header), "utf8").toString("base64url");
  const p = Buffer.from(JSON.stringify(body), "utf8").toString("base64url");
  const sig = createHmac("sha256", secret).update(`${h}.${p}`).digest("base64url");
  return `${h}.${p}.${sig}`;
}

export function verifySession(token: string, secret: string): SessionPayload | null {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [h, p, sig] = parts;
  try {
    const expected = createHmac("sha256", secret).update(`${h}.${p}`).digest("base64url");
    const sigBuf = Buffer.from(sig, "utf8");
    const expBuf = Buffer.from(expected, "utf8");
    if (sigBuf.length !== expBuf.length) return null;
    if (!timingSafeEqual(sigBuf, expBuf)) return null;
    const payload = JSON.parse(Buffer.from(p, "base64url").toString("utf8")) as SessionPayload;
    if (typeof payload.exp !== "number") return null;
    if (payload.exp < Math.floor(Date.now() / 1000)) return null;
    if (typeof payload.sub !== "number" || typeof payload.email !== "string" || typeof payload.username !== "string") {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}
