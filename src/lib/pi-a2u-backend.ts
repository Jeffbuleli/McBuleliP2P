import { Keypair } from "@stellar/stellar-sdk";
import PiNetwork from "pi-backend";
import type { PaymentDTO } from "pi-backend/dist/types";
import {
  extractPaymentId,
  piCreateA2UPaymentPlatform,
  piFetchPaymentPlatform,
} from "@/lib/pi-platform-payments";

export type PiA2UBackendRunResult =
  | { ok: true; paymentId: string; txid: string }
  | { ok: false; message: string; code?: string };

function paymentUid(p: PaymentDTO): string | null {
  const raw = (p as { user_uid?: unknown }).user_uid;
  return typeof raw === "string" && raw.trim() ? raw.trim() : null;
}

function paymentIdentifier(p: PaymentDTO): string | null {
  const id = p.identifier;
  return typeof id === "string" && id.trim() ? id.trim() : null;
}

function fromAddress(p: unknown): string | null {
  if (!p || typeof p !== "object") return null;
  const a = (p as { from_address?: unknown }).from_address;
  return typeof a === "string" && a.startsWith("G") ? a : null;
}

function isOngoingPaymentError(msg: string): boolean {
  return /complete the ongoing payment/i.test(msg);
}

function formatBackendError(e: unknown, step: string): string {
  if (e && typeof e === "object" && "response" in e) {
    const resp = (e as { response?: { status?: number; data?: unknown } })
      .response;
    if (resp?.data !== undefined) {
      const body =
        typeof resp.data === "string"
          ? resp.data
          : JSON.stringify(resp.data);
      return `${step}: HTTP ${resp.status ?? "?"} ${body.slice(0, 280)}`;
    }
    if (resp?.status) {
      return `${step}: HTTP ${resp.status}`;
    }
  }
  const msg = e instanceof Error ? e.message : String(e);
  return `${step}: ${msg}`;
}

function assertWalletMatchesApp(
  walletPrivateSeed: string,
  payment: unknown,
): string | null {
  const from = fromAddress(payment);
  if (!from) return null;
  let pub: string;
  try {
    pub = Keypair.fromSecret(walletPrivateSeed).publicKey();
  } catch {
    return "Invalid wallet seed format (must be 56-char S… secret).";
  }
  if (pub !== from) {
    return (
      `Pi app wallet mismatch: platform from_address is ${from}, but the configured seed is ${pub}. ` +
      "Set PI_TESTNET_APP_WALLET_SEED to the Staging app outgoing wallet secret from Pi Developers (Wallet), not the McB distributor unless it is the same G address."
    );
  }
  return null;
}

/**
 * Full Pi Testnet A2U: create → submit (Stellar) → complete.
 * @see https://github.com/pi-apps/pi-nodejs
 */
export async function runPiTestnetA2UBackend(args: {
  apiKey: string;
  walletPrivateSeed: string;
  uid: string;
  amount: number;
  memo: string;
  metadata: Record<string, unknown>;
}): Promise<PiA2UBackendRunResult> {
  const pi = new PiNetwork(args.apiKey, args.walletPrivateSeed);

  const paymentData = {
    uid: args.uid,
    amount: args.amount,
    memo: args.memo,
    metadata: args.metadata,
  };

  const finishPayment = async (paymentId: string): Promise<string> => {
    const dto = await piFetchPaymentPlatform(paymentId, args.apiKey);
    const mismatch = assertWalletMatchesApp(args.walletPrivateSeed, dto);
    if (mismatch) {
      throw new Error(mismatch);
    }
    const txid = await pi.submitPayment(paymentId);
    await pi.completePayment(paymentId, txid);
    return txid;
  };

  const tryResolveIncompleteForUser = async (): Promise<boolean> => {
    let list: PaymentDTO[];
    try {
      list = await pi.getIncompleteServerPayments();
    } catch {
      return false;
    }
    for (const row of list) {
      const pid = paymentIdentifier(row);
      if (!pid) continue;
      if (paymentUid(row) !== args.uid) continue;
      try {
        await finishPayment(pid);
        return true;
      } catch {
        /* try next */
      }
    }
    return false;
  };

  const runOnce = async (): Promise<PiA2UBackendRunResult> => {
    let paymentId: string;
    try {
      const created = await piCreateA2UPaymentPlatform({
        uid: args.uid,
        amount: args.amount,
        memo: args.memo,
        metadata: args.metadata,
        apiKey: args.apiKey,
      });
      paymentId = extractPaymentId(created) ?? "";
      if (!paymentId) {
        return { ok: false, message: "Pi returned no payment id.", code: "no_payment_id" };
      }
    } catch (e) {
      return {
        ok: false,
        message: formatBackendError(e, "create"),
        code: "pi_create",
      };
    }

    try {
      const txid = await finishPayment(paymentId);
      return { ok: true, paymentId, txid };
    } catch (e) {
      const msg = formatBackendError(e, "submit/complete");
      const code = msg.includes("wallet mismatch") ? "wallet_mismatch" : "pi_submit";
      return { ok: false, message: msg, code };
    }
  };

  const first = await runOnce();
  if (first.ok) return first;

  if (first.message && isOngoingPaymentError(first.message)) {
    const resolved = await tryResolveIncompleteForUser();
    if (resolved) return runOnce();
  }

  return first;
}