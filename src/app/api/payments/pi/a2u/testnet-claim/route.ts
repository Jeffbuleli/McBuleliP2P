import { NextResponse } from "next/server";
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { getSessionUserId } from "@/lib/session";
import {
  piMeFromAccessToken,
  piWalletScopeGranted,
} from "@/lib/pi-access-token-server";
import { createPiA2UPaymentForUser } from "@/lib/pi-a2u-create-server";
import { syncPiUidToSessionUser } from "@/lib/pi-sync-user-from-pi-me";
import { piTestnetClaimAmount } from "@/lib/pi-testnet-claim-config";
import { getDb, piPlatformPayments } from "@/db";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const bodyZ = z.object({
  /** Must match Pi Testnet SDK on pi-test2. */
  sandbox: z.literal(true),
  /** From Pi.authenticate(["username","payments","wallet_address"]). */
  accessToken: z.string().min(1),
});

export async function POST(req: Request) {
  if (process.env.PI_TESTNET_CLAIM_ENABLED !== "1") {
    return NextResponse.json({ message: "Not available." }, { status: 404 });
  }

  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const json = await req.json().catch(() => null);
  const parsed = bodyZ.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ message: "Invalid body." }, { status: 400 });
  }

  const db = getDb();
  const amount = piTestnetClaimAmount();
  const amountEnv = process.env.PI_TESTNET_CLAIM_AMOUNT?.trim();
  const amountServer = amountEnv ? Number(amountEnv) : amount;
  const payAmount =
    Number.isFinite(amountServer) && amountServer > 0 ? amountServer : amount;

  const [prior] = await db
    .select({ paymentId: piPlatformPayments.paymentId, status: piPlatformPayments.status })
    .from(piPlatformPayments)
    .where(
      and(
        eq(piPlatformPayments.userId, userId),
        eq(piPlatformPayments.kind, "A2U"),
        eq(piPlatformPayments.action, "pi_test_claim"),
      ),
    )
    .limit(1);
  if (prior && prior.status !== "CANCELLED") {
    return NextResponse.json(
      {
        message: "You already claimed Test-π for this account.",
        alreadyClaimed: true,
        code: "already_claimed",
      },
      { status: 409 },
    );
  }

  const pi = await piMeFromAccessToken(parsed.data.accessToken);
  if (!pi) {
    return NextResponse.json(
      { message: "Invalid Pi access token.", code: "invalid_pi_token" },
      { status: 401 },
    );
  }

  const synced = await syncPiUidToSessionUser(userId, pi);
  if (!synced.ok) {
    return NextResponse.json(
      { message: "Pi account linked to another user.", code: "pi_uid_already_linked" },
      { status: 409 },
    );
  }
  if (!piWalletScopeGranted(pi)) {
    console.error("[pi-a2u] wallet scope missing", {
      userId,
      scopes: pi.scopes,
    });
    return NextResponse.json(
      {
        message:
          "Approve Pi wallet sharing (wallet_address) so McBuleli can send Test-π.",
        code: "wallet_scope_required",
      },
      { status: 409 },
    );
  }

  const memo =
    process.env.PI_TESTNET_CLAIM_MEMO?.trim() || "McBuleli Testnet claim";

  const result = await createPiA2UPaymentForUser({
    userId,
    amount: payAmount,
    memo,
    sandbox: true,
    action: "pi_test_claim",
    metadata: { product: "pi_testnet_claim" },
  });

  if (!result.ok) {
    const status =
      result.code === "no_pi_uid"
        ? 409
        : result.code === "wallet_seed" || result.code === "wallet_mismatch"
          ? 503
          : result.code === "api_key"
            ? 503
            : result.code === "not_found"
              ? 404
              : 502;
    return NextResponse.json(
      { message: result.message, code: result.code },
      { status },
    );
  }

  return NextResponse.json({
    ok: true,
    paymentId: result.paymentId,
    amount: payAmount,
  });
}