import { NextResponse } from "next/server";
import { z } from "zod";
import { ACCOUNT_COOKIE, accountCookieOptions } from "@/lib/citizen/account-session";
import { startSession } from "@/lib/citizen/accounts";
import { clientIp, rateLimit, rateLimitResponse } from "@/lib/security/rate-limit";

const bodySchema = z.object({
  email: z.string().trim().email().max(120),
  password: z.string().min(8).max(80),
});

export async function POST(req: Request) {
  const rl = rateLimit(`citizen-login:${clientIp(req)}`, 8, 60_000);
  if (!rl.ok) return rateLimitResponse(rl.retryAfterSec);
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }
  const result = startSession(parsed.data.email, parsed.data.password);
  if (result === "unconfirmed") {
    return NextResponse.json({ error: "unconfirmed" }, { status: 403 });
  }
  if (result === "bad") {
    return NextResponse.json({ error: "invalid_login" }, { status: 401 });
  }
  const res = NextResponse.json({
    ok: true,
    email: result.account.email,
    firstName: result.account.firstName,
    phone: result.account.phone,
  });
  res.cookies.set(
    ACCOUNT_COOKIE,
    result.token,
    accountCookieOptions(process.env.NODE_ENV === "production"),
  );
  return res;
}
