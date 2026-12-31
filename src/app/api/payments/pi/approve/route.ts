import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUserId } from "@/lib/session";
import { getDb, piPlatformPayments } from "@/db";
import {
  PiNetworkApiKeyMissingError,
  PiNetworkTestApiKeyMissingError,
} from "@/lib/pi-network-env";
import { getPiNetworkApiKeyForSandbox } from "@/lib/pi-network-env";
import { resolvePiPlatformApiKeyForPaymentId } from "@/lib/pi-platform-payment-key";
import { piApprovePaymentPlatform } from "@/lib/pi-platform-payments";
import {
  PI_U2A_ACTIONS,
  assertPiMainnetDonateAllowed,
  mergePiU2APaymentMeta,
  upsertPiU2APaymentRecord,
} from "@/lib/pi-u2a-server-record";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const bodyZ = z.object({
  paymentId: z.string().min(8),
  /** When set with action/amount/memo, records the payment in one hop (Pi Wallet approval TTL). */
  sandbox: z.boolean().optional(),
  action: z.enum(PI_U2A_ACTIONS).optional(),
  actionRefId: z.string().uuid().optional(),
  amount: z.string().min(1).optional(),
  memo: z.string().min(1).optional(),
  meta: z.record(z.string(), z.unknown()).optional(),
});

export async function POST(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const json = await req.json().catch(() => null);
  const parsed = bodyZ.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ message: "Invalid body." }, { status: 400 });
  }

  const {
    paymentId,
    sandbox,
    action,
    actionRefId,
    amount,
    memo,
    meta,
  } = parsed.data;

  try {
    if (action && amount && memo) {
      try {
        assertPiMainnetDonateAllowed(action, sandbox);
      } catch (e) {
        const code = e instanceof Error ? e.message : "";
        if (code === "mainnet_donate_sandbox_conflict") {
          return NextResponse.json(
            { message: "Mainnet donate must use production Pi SDK." },
            { status: 400 },
          );
        }
        if (code === "mainnet_donate_disabled") {
          return NextResponse.json({ message: "Not available." }, { status: 404 });
        }
        throw e;
      }
    }

    const apiKey =
      sandbox === true || sandbox === false
        ? getPiNetworkApiKeyForSandbox(sandbox)
        : (await resolvePiPlatformApiKeyForPaymentId(paymentId, sandbox)).apiKey;
    const data = await piApprovePaymentPlatform(paymentId, apiKey);

    if (action && amount && memo) {
      await upsertPiU2APaymentRecord({
        userId,
        paymentId,
        action,
        amount,
        memo,
        actionRefId,
        meta: mergePiU2APaymentMeta(meta, sandbox),
      });
    }
    const db = getDb();
    await db
      .insert(piPlatformPayments)
      .values({
        userId,
        kind: "U2A",
        paymentId,
        amount: amount ?? "0",
        memo: memo ?? "",
        action: action ?? "wallet_test",
        actionRefId: actionRefId ?? null,
        status: "APPROVED",
        meta: mergePiU2APaymentMeta(meta, sandbox),
      })
      .onConflictDoUpdate({
        target: piPlatformPayments.paymentId,
        set: { status: "APPROVED", updatedAt: new Date() },
      });
    return NextResponse.json({ ok: true, payment: data });
  } catch (e) {
    if (
      e instanceof PiNetworkApiKeyMissingError ||
      e instanceof PiNetworkTestApiKeyMissingError
    ) {
      return NextResponse.json({ message: e.message }, { status: 503 });
    }
    const code = e instanceof Error ? e.message : "";
    if (code === "missing_action_ref" || code === "ad_not_found") {
      return NextResponse.json({ message: "Not found." }, { status: 404 });
    }
    const msg = e instanceof Error ? e.message : "Approve failed.";
    return NextResponse.json({ message: msg }, { status: 502 });
  }
}