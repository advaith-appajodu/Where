import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { insertUser, findUserByIdentifier } from "@/lib/auth/db";
import { hashPassword } from "@/lib/auth/password";
import { signSession } from "@/lib/auth/tokens";
import { validateEmail, validateUsername, validatePassword } from "@/lib/auth/validate";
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
      console.error(`[auth] registration blocked: ${configError}`);
      return NextResponse.json({ error: "Authentication service is not configured correctly." }, { status: 503 });
    }

    const body = await request.json();

    const emailParsed = validateEmail(body?.email);
    if (!emailParsed.ok) return NextResponse.json({ error: emailParsed.error }, { status: 400 });
    const userParsed = validateUsername(body?.username);
    if (!userParsed.ok) return NextResponse.json({ error: userParsed.error }, { status: 400 });
    const passParsed = validatePassword(body?.password);
    if (!passParsed.ok) return NextResponse.json({ error: passParsed.error }, { status: 400 });

    if (findUserByIdentifier(emailParsed.value) || findUserByIdentifier(userParsed.value)) {
      return NextResponse.json({ error: "Email or username already registered" }, { status: 409 });
    }

    const passwordHash = hashPassword(passParsed.value);
    const id = insertUser({ email: emailParsed.value, username: userParsed.value, passwordHash });

    const secret = getSessionSecret();
    const maxAge = sessionMaxAgeSec();
    const token = signSession({ sub: id, email: emailParsed.value, username: userParsed.value }, secret, maxAge);

    const cookieStore = await cookies();
    cookieStore.set(COOKIE_NAME, token, cookieOptions(maxAge));

    return NextResponse.json(
      { user: { id, email: emailParsed.value, username: userParsed.value } },
      { status: 201 }
    );
  } catch (e: unknown) {
    if (e && typeof e === "object" && "code" in e && String((e as { code?: string }).code).includes("SQLITE_CONSTRAINT")) {
      return NextResponse.json({ error: "Email or username already registered" }, { status: 409 });
    }
    console.error(e);
    return NextResponse.json({ error: "Could not register" }, { status: 500 });
  }
}
