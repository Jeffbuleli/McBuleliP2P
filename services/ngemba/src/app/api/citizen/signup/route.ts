import { NextResponse } from "next/server";
import { z } from "zod";
import { sendSignupConfirmation } from "@/lib/citizen/account-mail";
import { issueSignup } from "@/lib/citizen/accounts";
import { clientIp, rateLimit, rateLimitResponse } from "@/lib/security/rate-limit";

const bodySchema = z.object({
  email: z.string().trim().email().max(120),
  password: z.string().min(8).max(80),
  firstName: z.string().trim().max(80).optional().default(""),
  phone: z.string().trim().max(24).optional().default(""),
});

export async function POST(req: Request) {
  const ip = clientIp(req);
  const rl = rateLimit(`citizen-signup:${ip}`, 5, 60_000);
  if (!rl.ok) return rateLimitResponse(rl.retryAfterSec);

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }

  const issued = issueSignup(parsed.data);
  if (!issued) {
    return NextResponse.json({
      ok: true,
      pending: false,
      message:
        "Si un compte existe déjà, utilisez « Mot de passe oublié ».",
    });
  }

  const sent = await sendSignupConfirmation(issued.account.email, issued.token);
  if (!sent) {
    return NextResponse.json(
      { error: "email_failed" },
      { status: 502 },
    );
  }
  return NextResponse.json({
    ok: true,
    pending: true,
    message: "Email de confirmation envoyé. Ouvrez-le pour activer le compte.",
  });
}
