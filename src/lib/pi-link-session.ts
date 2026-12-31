"use client";

import { fetchWithDeadline } from "@/lib/fetch-with-deadline";
import { piInit } from "@/lib/pi-browser";

export type LinkPiSessionResult =
  | { ok: true }
  | {
      ok: false;
      code: "no_sdk" | "no_token" | "unauthorized" | "pi_uid_already_linked" | "link_failed";
      message?: string;
    };

async function sessionPiLinked(): Promise<boolean> {
  const res = await fetchWithDeadline("/api/auth/me", { credentials: "same-origin" }, 15_000);
  const data = (await res.json().catch(() => ({}))) as {
    user?: { piLinked?: boolean };
  };
  return Boolean(data.user?.piLinked);
}

/**
 * Attach the Pi pioneer's uid to the current McBuleli session (email login + Pi Browser).
 * Required for A2U Claim when `piLinked` is false; U2A Donate does not need this row.
 */
export async function linkPiAccountToSession(): Promise<LinkPiSessionResult> {
  const Pi = await piInit().catch(() => null);
  if (!Pi?.authenticate) {
    return { ok: false, code: "no_sdk" };
  }

  let accessToken: string | null = null;
  try {
    const res = await Promise.resolve(
      Pi.authenticate(["username"], async () => {}),
    );
    const t = (res as unknown as { accessToken?: unknown })?.accessToken;
    accessToken = typeof t === "string" && t.trim() ? t.trim() : null;
  } catch {
    accessToken = null;
  }
  if (!accessToken) {
    return { ok: false, code: "no_token" };
  }

  const apiRes = await fetchWithDeadline(
    "/api/auth/pi/link",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ accessToken }),
    },
    30_000,
  );
  const data = (await apiRes.json().catch(() => ({}))) as {
    error?: string;
    message?: string;
  };
  if (apiRes.status === 401) {
    return { ok: false, code: "unauthorized" };
  }
  if (apiRes.status === 409 && data.error === "pi_uid_already_linked") {
    return { ok: false, code: "pi_uid_already_linked" };
  }
  if (!apiRes.ok) {
    return {
      ok: false,
      code: "link_failed",
      message:
        typeof data.error === "string"
          ? data.error
          : typeof data.message === "string"
            ? data.message
            : undefined,
    };
  }
  return { ok: true };
}

/** Pi link popup only when the server has no `pi_uid` for this McBuleli account. */
export async function ensurePiLinkedForPayout(): Promise<LinkPiSessionResult> {
  try {
    if (await sessionPiLinked()) {
      return { ok: true };
    }
  } catch {
    /* fall through to link attempt */
  }
  return linkPiAccountToSession();
}