import { and, eq } from "drizzle-orm";
import { getDb, p2pAds, piPlatformPayments } from "@/db";

export const PI_U2A_ACTIONS = [
  "wallet_test",
  "p2p_ad_boost",
  "pi_test_donate",
  "pi_mainnet_donate",
] as const;

export type PiU2AServerAction = (typeof PI_U2A_ACTIONS)[number];

export function mergePiU2APaymentMeta(
  meta: Record<string, unknown> | undefined,
  sandbox: boolean | undefined,
): Record<string, unknown> | null {
  const merged: Record<string, unknown> = {
    ...(meta ?? {}),
    ...(sandbox === true ? { piSandbox: true } : {}),
  };
  return Object.keys(merged).length > 0 ? merged : null;
}

export function assertPiMainnetDonateAllowed(
  action: PiU2AServerAction,
  sandbox: boolean | undefined,
): void {
  if (action !== "pi_mainnet_donate") return;
  if (sandbox === true) {
    throw new Error("mainnet_donate_sandbox_conflict");
  }
  if (process.env.PI_MAINNET_DONATE_ENABLED !== "1") {
    throw new Error("mainnet_donate_disabled");
  }
}

/** Upsert payment row before platform approve (Pi Wallet ~8s approval window). */
export async function upsertPiU2APaymentRecord(args: {
  userId: string;
  paymentId: string;
  action: PiU2AServerAction;
  amount: string;
  memo: string;
  actionRefId?: string | null;
  meta: Record<string, unknown> | null;
}): Promise<void> {
  const db = getDb();

  if (args.action === "p2p_ad_boost") {
    if (!args.actionRefId) {
      throw new Error("missing_action_ref");
    }
    const [ad] = await db
      .select({ id: p2pAds.id })
      .from(p2pAds)
      .where(and(eq(p2pAds.id, args.actionRefId), eq(p2pAds.userId, args.userId)))
      .limit(1);
    if (!ad) {
      throw new Error("ad_not_found");
    }
  }

  await db
    .insert(piPlatformPayments)
    .values({
      userId: args.userId,
      kind: "U2A",
      paymentId: args.paymentId,
      amount: args.amount,
      memo: args.memo,
      action: args.action,
      actionRefId: args.actionRefId ?? null,
      status: "INITIATED",
      meta: args.meta,
    })
    .onConflictDoUpdate({
      target: piPlatformPayments.paymentId,
      set: {
        amount: args.amount,
        memo: args.memo,
        action: args.action,
        actionRefId: args.actionRefId ?? null,
        meta: args.meta,
        updatedAt: new Date(),
      },
    });
}