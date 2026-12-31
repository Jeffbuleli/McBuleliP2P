import { eq } from "drizzle-orm";
import { getDb, piPlatformPayments, users } from "@/db";
import { runPiTestnetA2UBackend } from "@/lib/pi-a2u-backend";
import {
  getPiNetworkApiKeyForSandbox,
  getPiTestnetAppWalletSeed,
  PiNetworkApiKeyMissingError,
  PiNetworkTestApiKeyMissingError,
} from "@/lib/pi-network-env";

export type PiA2UCreateResult =
  | { ok: true; paymentId: string; userId: string; txid?: string }
  | { ok: false; code: string; message: string };

export async function createPiA2UPaymentForUser(args: {
  userId: string;
  amount: number;
  memo: string;
  sandbox: boolean;
  action: string;
  metadata?: Record<string, unknown>;
}): Promise<PiA2UCreateResult> {
  const db = getDb();
  const [u] = await db
    .select({ id: users.id, piUid: users.piUid })
    .from(users)
    .where(eq(users.id, args.userId))
    .limit(1);
  if (!u) {
    return { ok: false, code: "not_found", message: "User not found." };
  }
  if (!u.piUid?.trim()) {
    return {
      ok: false,
      code: "no_pi_uid",
      message: "Connect with Pi first (Pi Browser login).",
    };
  }

  if (!args.sandbox) {
    return {
      ok: false,
      code: "mainnet_a2u",
      message: "Mainnet A2U is not configured on this server.",
    };
  }

  try {
    const apiKey = getPiNetworkApiKeyForSandbox(true);
    const walletSeed = getPiTestnetAppWalletSeed();
    const meta: Record<string, unknown> = {
      ...(args.metadata ?? {}),
      piSandbox: true,
    };

    const run = await runPiTestnetA2UBackend({
      apiKey,
      walletPrivateSeed: walletSeed,
      uid: u.piUid,
      amount: args.amount,
      memo: args.memo,
      metadata: meta,
    });

    if (!run.ok) {
      console.error("[pi-a2u] backend failed", {
        action: args.action,
        userId: u.id,
        message: run.message.slice(0, 300),
      });
      return {
        ok: false,
        code: run.code ?? "pi_error",
        message: run.message,
      };
    }

    const recordMeta = { ...meta, txid: run.txid };

    await db
      .insert(piPlatformPayments)
      .values({
        userId: u.id,
        kind: "A2U",
        paymentId: run.paymentId,
        amount: String(args.amount),
        memo: args.memo,
        action: args.action,
        actionRefId: null,
        status: "COMPLETED",
        txid: run.txid,
        meta: recordMeta,
      })
      .onConflictDoUpdate({
        target: piPlatformPayments.paymentId,
        set: {
          status: "COMPLETED",
          txid: run.txid,
          meta: recordMeta,
        },
      });

    return {
      ok: true,
      paymentId: run.paymentId,
      userId: u.id,
      txid: run.txid,
    };
  } catch (e) {
    if (
      e instanceof PiNetworkApiKeyMissingError ||
      e instanceof PiNetworkTestApiKeyMissingError
    ) {
      return { ok: false, code: "api_key", message: e.message };
    }
    const msg = e instanceof Error ? e.message : "A2U create failed.";
    if (/PI_TESTNET_APP_WALLET_SEED/i.test(msg)) {
      return { ok: false, code: "wallet_seed", message: msg };
    }
    console.error("[pi-a2u] unexpected", {
      action: args.action,
      message: msg.slice(0, 300),
    });
    return { ok: false, code: "pi_error", message: msg };
  }
}