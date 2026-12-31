import type { PaymentDTO } from "pi-backend/dist/types";

export type PiA2UBackendRunResult =
  | { ok: true; paymentId: string; txid: string }
  | { ok: false; message: string };

function paymentUid(p: PaymentDTO): string | null {
  const raw = (p as { user_uid?: unknown }).user_uid;
  return typeof raw === "string" && raw.trim() ? raw.trim() : null;
}

function paymentIdentifier(p: PaymentDTO): string | null {
  const id = p.identifier;
  return typeof id === "string" && id.trim() ? id.trim() : null;
}

function isOngoingPaymentError(msg: string): boolean {
  return /complete the ongoing payment/i.test(msg);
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
  const PiNetwork = (await import("pi-backend")).default;
  const pi = new PiNetwork(args.apiKey, args.walletPrivateSeed);

  const paymentData = {
    uid: args.uid,
    amount: args.amount,
    memo: args.memo,
    metadata: args.metadata,
  };

  const finishPayment = async (paymentId: string): Promise<string> => {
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

  try {
    const paymentId = await pi.createPayment(paymentData);
    const txid = await finishPayment(paymentId);
    return { ok: true, paymentId, txid };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (isOngoingPaymentError(msg)) {
      const resolved = await tryResolveIncompleteForUser();
      if (resolved) {
        try {
          const paymentId = await pi.createPayment(paymentData);
          const txid = await finishPayment(paymentId);
          return { ok: true, paymentId, txid };
        } catch (retryErr) {
          const retryMsg =
            retryErr instanceof Error ? retryErr.message : String(retryErr);
          return { ok: false, message: retryMsg };
        }
      }
    }
    return { ok: false, message: msg };
  }
}