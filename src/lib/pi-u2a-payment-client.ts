"use client";

import { fetchWithDeadline } from "@/lib/fetch-with-deadline";
import {
  paymentIdFromPiSdk,
  piAuthenticateForPayments,
  piInit,
  resolvePiSdkSandbox,
} from "@/lib/pi-browser";

export type PiU2AAction =
  | "wallet_test"
  | "p2p_ad_boost"
  | "pi_test_donate"
  | "pi_mainnet_donate";

export type RunPiU2APaymentArgs = {
  amount: number;
  memo: string;
  action: PiU2AAction;
  actionRefId?: string;
  metadata?: Record<string, unknown>;
};

async function postJson(
  path: string,
  body: Record<string, unknown>,
  timeoutMs = 45_000,
): Promise<{ ok: boolean; message?: string }> {
  const res = await fetchWithDeadline(
    path,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      credentials: "same-origin",
    },
    timeoutMs,
  );
  const data = (await res.json().catch(() => ({}))) as {
    message?: string;
    ok?: boolean;
  };
  if (!res.ok) {
    return {
      ok: false,
      message:
        typeof data.message === "string" ? data.message : `HTTP ${res.status}`,
    };
  }
  return { ok: true };
}

/**
 * Standard Pi SDK U2A flow: createPayment → server init/approve → user signs in Pi Wallet → complete.
 */
export async function runPiU2APayment(
  args: RunPiU2APaymentArgs,
): Promise<{ ok: true } | { ok: false; code: "no_sdk" | "cancelled" | "error"; message?: string }> {
  const Pi = await piInit().catch(() => null);
  if (!Pi?.createPayment) {
    return { ok: false, code: "no_sdk" };
  }
  await piAuthenticateForPayments(Pi);

  const sandbox = resolvePiSdkSandbox();
  const amount = args.amount;

  return new Promise((resolve) => {
    Pi.createPayment!(
      {
        amount,
        memo: args.memo,
        metadata: {
          ...(args.metadata ?? {}),
          action: args.action,
        },
      },
      {
        onReadyForServerApproval: async (paymentId: string) => {
          const init = await postJson("/api/payments/pi/u2a/init", {
            paymentId,
            action: args.action,
            actionRefId: args.actionRefId,
            amount: String(amount),
            memo: args.memo,
            meta: args.metadata,
            sandbox,
          });
          if (!init.ok) {
            throw new Error(init.message ?? "init_failed");
          }
          const approved = await postJson("/api/payments/pi/approve", {
            paymentId,
          });
          if (!approved.ok) {
            throw new Error(approved.message ?? "approve_failed");
          }
        },
        onReadyForServerCompletion: async (paymentId: string, txid: string) => {
          const done = await postJson("/api/payments/pi/complete", {
            paymentId,
            txid,
          });
          if (!done.ok) {
            throw new Error(done.message ?? "complete_failed");
          }
          resolve({ ok: true });
        },
        onCancel: () => {
          resolve({ ok: false, code: "cancelled" });
        },
        onError: (error: Error, payment?: unknown) => {
          void payment;
          const incompleteId = paymentIdFromPiSdk(payment);
          resolve({
            ok: false,
            code: "error",
            message: incompleteId
              ? `${error.message} (${incompleteId})`
              : error.message,
          });
        },
      },
    );
  });
}