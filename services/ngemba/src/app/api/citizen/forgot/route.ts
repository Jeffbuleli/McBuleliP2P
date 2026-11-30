import { NextResponse } from "next/server";
import { z } from "zod";
import { sendPasswordReset } from "@/lib/citizen/account-mail";
import { issueReset } from "@/lib/citizen/accounts";
import { clientIp, rateLimit, rateLimitResponse } from "@/lib/security/rate-limit";

const bodySchema = z.object({
  email: z.string().trim().email().max(120),
});

export async function POST(req: Request) {
  const rl = rateLimit(`citizen-forgot:${clientIp(req)}`, 5, 60_000);
  if (!rl.ok) return rateLimitResponse(rl.retryAfterSec);

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }
  const issued = issueReset(parsed.data.email);
  if (issued) await sendPasswordReset(parsed.data.email, issued.token);
  return NextResponse.json({
    ok: true,
    message:
      "Si un compte confirmé existe pour cette adresse, un email de nouveau mot de passe vient de partir.",
  });
}
