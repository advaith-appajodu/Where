const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(raw: string): string {
  return String(raw || "").trim().toLowerCase();
}

type ValidationResult = { ok: true; value: string } | { ok: false; error: string };

export function validateUsername(raw: string): ValidationResult {
  const s = String(raw || "").trim().toLowerCase();
  if (s.length < 3 || s.length > 32) return { ok: false, error: "Username must be 3–32 characters" };
  if (!/^[a-z0-9_]+$/.test(s)) return { ok: false, error: "Username may only contain letters, numbers, and underscores" };
  return { ok: true, value: s };
}

export function validateEmail(raw: string): ValidationResult {
  const s = normalizeEmail(raw);
  if (s.length === 0) return { ok: false, error: "Email is required" };
  if (!EMAIL_RE.test(s)) return { ok: false, error: "Invalid email format" };
  return { ok: true, value: s };
}

export function validatePassword(plain: unknown): ValidationResult {
  const s = typeof plain === "string" ? plain : "";
  if (s.length < 8) return { ok: false, error: "Password must be at least 8 characters" };
  if (s.length > 256) return { ok: false, error: "Password is too long" };
  return { ok: true, value: s };
}
