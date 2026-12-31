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

export type PiU2APaymentResult =
  | { ok: true }
  | {
      ok: false;
      code: "no_sdk" | "cancelled" | "error" | "timeout";
      message?: string;
    };

const AUTH_TIMEOUT_MS = 45_000;
const PAYMENT_FLOW_TIMEOUT_MS = 120_000;

async function postJson(
  path: string,
  body: Record<string, unknown>,
  timeoutMs = 20_000,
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

function withTimeout<T>(promise: Promise<T>, ms: number, code: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const tid = window.setTimeout(() => reject(new Error(code)), ms);
    promise
      .then((v) => {
        window.clearTimeout(tid);
        resolve(v);
      })
      .catch((e) => {
        window.clearTimeout(tid);
        reject(e);
      });
  });
}

/**
 * Standard Pi SDK U2A flow: createPayment → server approve → user signs → complete.
 */
async function runPiU2APaymentFlow(
  args: RunPiU2APaymentArgs,
): Promise<PiU2APaymentResult> {
  const Pi = await piInit().catch(() => null);
  if (!Pi?.createPayment) {
    return { ok: false, code: "no_sdk" };
  }

  try {
    await withTimeout(
      piAuthenticateForPayments(Pi),
      AUTH_TIMEOUT_MS,
      "pi_auth_timeout",
    );
  } catch (e) {
    return {
      ok: false,
      code: "error",
      message: e instanceof Error ? e.message : "pi_auth_failed",
    };
  }

  const sandbox = resolvePiSdkSandbox();
  const amount = args.amount;

  return new Promise((resolve) => {
    let settled = false;
    const finish = (result: PiU2APaymentResult) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };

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
          try {
            const approved = await postJson("/api/payments/pi/approve", {
              paymentId,
              action: args.action,
              actionRefId: args.actionRefId,
              amount: String(amount),
              memo: args.memo,
              meta: args.metadata,
              sandbox,
            });
            if (!approved.ok) {
              finish({
                ok: false,
                code: "error",
                message: approved.message ?? "approve_failed",
              });
              throw new Error(approved.message ?? "approve_failed");
            }
          } catch (e) {
            if (!settled) {
              finish({
                ok: false,
                code: "error",
                message: e instanceof Error ? e.message : "approve_failed",
              });
            }
            throw e;
          }
        },
        onReadyForServerCompletion: async (paymentId: string, txid: string) => {
          try {
            const done = await postJson("/api/payments/pi/complete", {
              paymentId,
              txid,
              sandbox,
            });
            if (!done.ok) {
              finish({
                ok: false,
                code: "error",
                message: done.message ?? "complete_failed",
              });
              throw new Error(done.message ?? "complete_failed");
            }
            finish({ ok: true });
          } catch (e) {
            if (!settled) {
              finish({
                ok: false,
                code: "error",
                message: e instanceof Error ? e.message : "complete_failed",
              });
            }
            throw e;
          }
        },
        onCancel: () => {
          finish({ ok: false, code: "cancelled" });
        },
        onError: (error: Error, payment?: unknown) => {
          const incompleteId = paymentIdFromPiSdk(payment);
          finish({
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

export async function runPiU2APayment(
  args: RunPiU2APaymentArgs,
): Promise<PiU2APaymentResult> {
  try {
    return await withTimeout(
      runPiU2APaymentFlow(args),
      PAYMENT_FLOW_TIMEOUT_MS,
      "pi_payment_timeout",
    );
  } catch (e) {
    if (e instanceof Error && e.message === "pi_payment_timeout") {
      return { ok: false, code: "timeout" };
    }
    throw e;
  }
}