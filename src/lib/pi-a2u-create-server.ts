import { eq } from "drizzle-orm";
import { getDb, piPlatformPayments, users } from "@/db";
import {
  getPiNetworkApiKeyForSandbox,
  PiNetworkApiKeyMissingError,
  PiNetworkTestApiKeyMissingError,
} from "@/lib/pi-network-env";
import {
  extractPaymentId,
  piCreateA2UPaymentPlatform,
} from "@/lib/pi-platform-payments";

export type PiA2UCreateResult =
  | { ok: true; paymentId: string; userId: string }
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

  try {
    const apiKey = getPiNetworkApiKeyForSandbox(args.sandbox);
    const meta: Record<string, unknown> = {
      ...(args.metadata ?? {}),
      ...(args.sandbox ? { piSandbox: true } : {}),
    };
    const r = await piCreateA2UPaymentPlatform({
      uid: u.piUid,
      amount: args.amount,
      memo: args.memo,
      metadata: meta,
      apiKey,
    });
    const paymentId = extractPaymentId(r);
    if (!paymentId) {
      return {
        ok: false,
        code: "no_payment_id",
        message: "Pi returned no payment id.",
      };
    }

    await db
      .insert(piPlatformPayments)
      .values({
        userId: u.id,
        kind: "A2U",
        paymentId,
        amount: String(args.amount),
        memo: args.memo,
        action: args.action,
        actionRefId: null,
        status: "INITIATED",
        meta: Object.keys(meta).length > 0 ? meta : null,
      })
      .onConflictDoNothing();

    return { ok: true, paymentId, userId: u.id };
  } catch (e) {
    if (
      e instanceof PiNetworkApiKeyMissingError ||
      e instanceof PiNetworkTestApiKeyMissingError
    ) {
      return { ok: false, code: "api_key", message: e.message };
    }
    const msg = e instanceof Error ? e.message : "A2U create failed.";
    return { ok: false, code: "pi_error", message: msg };
  }
}