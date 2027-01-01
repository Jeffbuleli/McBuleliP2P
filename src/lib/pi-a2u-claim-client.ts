"use client";

import { fetchWithDeadline } from "@/lib/fetch-with-deadline";
import {
  paymentIdFromPiSdk,
  piInit,
  resolvePiSdkSandbox,
} from "@/lib/pi-browser";

export type PiA2UClaimResult =
  | { ok: true }
  | {
      ok: false;
      code:
        | "no_sdk"
        | "no_token"
        | "cancelled"
        | "timeout"
        | "already_claimed"
        | "pi_uid_taken"
        | "wallet_scope_required"
        | "unauthorized"
        | "error";
      message?: string;
    };

const AUTH_TIMEOUT_MS = 55_000;
const CLAIM_TIMEOUT_MS = 90_000;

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
 * Pi Testnet A2U claim — same SDK entry as Donate: authenticate(payments) then server payout.
 */
export async function runPiTestnetA2UClaim(): Promise<PiA2UClaimResult> {
  const Pi = await piInit().catch(() => null);
  if (!Pi?.authenticate) {
    return { ok: false, code: "no_sdk" };
  }

  const sandbox = resolvePiSdkSandbox();
  if (!sandbox) {
    return { ok: false, code: "error", message: "testnet_only" };
  }

  let accessToken: string | null = null;
  try {
    const authRes = await withTimeout(
      Promise.resolve(
        Pi.authenticate(
          ["username", "payments", "wallet_address"],
          async (payment: unknown) => {
            const pid = paymentIdFromPiSdk(payment);
            if (!pid) return;
            const res = await fetchWithDeadline(
              "/api/payments/pi/incomplete",
              {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                credentials: "same-origin",
                body: JSON.stringify({ payment, sandbox: true }),
              },
              45_000,
            );
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
              throw new Error(
                typeof data === "object" &&
                  data !== null &&
                  "message" in data &&
                  typeof (data as { message: unknown }).message === "string"
                  ? (data as { message: string }).message
                  : "pi_incomplete_payment_failed",
              );
            }
          },
        ),
      ),
      AUTH_TIMEOUT_MS,
      "pi_auth_timeout",
    );
    const t = (authRes as unknown as { accessToken?: unknown })?.accessToken;
    accessToken = typeof t === "string" && t.trim() ? t.trim() : null;
  } catch (e) {
    const m = e instanceof Error ? e.message : "";
    if (m === "pi_auth_timeout") {
      return { ok: false, code: "timeout" };
    }
    return {
      ok: false,
      code: "error",
      message: m || "pi_auth_failed",
    };
  }

  if (!accessToken) {
    return { ok: false, code: "no_token" };
  }

  const res = await fetchWithDeadline(
    "/api/payments/pi/a2u/testnet-claim",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ sandbox: true, accessToken }),
    },
    CLAIM_TIMEOUT_MS,
  );
  const data = (await res.json().catch(() => ({}))) as {
    message?: string;
    code?: string;
    alreadyClaimed?: boolean;
  };

  if (res.status === 401) {
    return { ok: false, code: "unauthorized" };
  }
  if (res.status === 409) {
    if (data.alreadyClaimed || data.code === "already_claimed") {
      return { ok: false, code: "already_claimed" };
    }
    if (data.code === "pi_uid_already_linked") {
      return { ok: false, code: "pi_uid_taken" };
    }
    if (data.code === "wallet_scope_required") {
      return { ok: false, code: "wallet_scope_required" };
    }
  }
  if (!res.ok) {
    return {
      ok: false,
      code: "error",
      message: typeof data.message === "string" ? data.message : undefined,
    };
  }
  return { ok: true };
}