import { NextResponse } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { getDb, users } from "@/db";
import { getSessionUserId } from "@/lib/session";
import { UserRole } from "@/lib/roles";
import { createPiA2UPaymentForUser } from "@/lib/pi-a2u-create-server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const bodyZ = z.object({
  userId: z.string().uuid(),
  amount: z.number().positive(),
  memo: z.string().min(1).max(140),
  metadata: z.record(z.string(), z.unknown()).optional(),
  /** Use Pi Testnet server key + Testnet payouts (super-admin tooling). */
  sandbox: z.boolean().optional(),
});

export async function POST(req: Request) {
  const callerId = await getSessionUserId();
  if (!callerId) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const db = getDb();
  const [caller] = await db
    .select({ role: users.role })
    .from(users)
    .where(eq(users.id, callerId))
    .limit(1);
  if (!caller || caller.role !== UserRole.SUPER_ADMIN) {
    return NextResponse.json({ message: "Forbidden" }, { status: 403 });
  }

  const json = await req.json().catch(() => null);
  const parsed = bodyZ.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ message: "Invalid body." }, { status: 400 });
  }

  const result = await createPiA2UPaymentForUser({
    userId: parsed.data.userId,
    amount: parsed.data.amount,
    memo: parsed.data.memo,
    sandbox: parsed.data.sandbox === true,
    action: "a2u_payout",
    metadata: parsed.data.metadata,
  });

  if (!result.ok) {
    const status =
      result.code === "no_pi_uid"
        ? 409
        : result.code === "api_key"
          ? 503
          : result.code === "not_found"
            ? 404
            : 502;
    return NextResponse.json({ message: result.message }, { status });
  }

  return NextResponse.json({ ok: true, paymentId: result.paymentId });
}

