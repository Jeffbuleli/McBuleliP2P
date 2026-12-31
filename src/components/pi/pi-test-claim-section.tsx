"use client";

import Image from "next/image";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useI18n } from "@/components/i18n-provider";
import {
  canUsePiSdkAuth,
  isPiBrowser,
  resolvePiSdkSandbox,
} from "@/lib/pi-browser";
import { fetchWithDeadline } from "@/lib/fetch-with-deadline";
import {
  piTestnetClaimAmount,
  shouldShowPiTestnetClaimSection,
} from "@/lib/pi-testnet-claim-config";
import { linkPiAccountToSession } from "@/lib/pi-link-session";

export function PiTestClaimSection() {
  const { t } = useI18n();
  const [visible, setVisible] = useState(false);
  const amount = useMemo(() => piTestnetClaimAmount(), []);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [ok, setOk] = useState(false);

  useEffect(() => {
    setVisible(shouldShowPiTestnetClaimSection(resolvePiSdkSandbox()));
  }, []);

  const canClaim =
    typeof window !== "undefined" && (canUsePiSdkAuth() || isPiBrowser());

  const claim = useCallback(async () => {
    setMsg(null);
    setOk(false);
    setBusy(true);
    try {
      const linked = await linkPiAccountToSession();
      if (!linked.ok) {
        if (linked.code === "pi_uid_already_linked") {
          setMsg(t("pi_test_claim_uid_taken"));
          return;
        }
        if (linked.code === "no_sdk" || linked.code === "no_token") {
          setMsg(t("pi_test_claim_pi_browser_only"));
          return;
        }
        if (linked.code === "unauthorized") {
          setMsg(t("pi_test_claim_need_login"));
          return;
        }
        setMsg(t("pi_test_claim_failed"));
        return;
      }

      const res = await fetchWithDeadline(
        "/api/payments/pi/a2u/testnet-claim",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ sandbox: true }),
        },
        30_000,
      );
      const data = (await res.json().catch(() => ({}))) as {
        message?: string;
        alreadyClaimed?: boolean;
        code?: string;
        ok?: boolean;
      };
      if (res.status === 409) {
        if (data.alreadyClaimed || data.code === "already_claimed") {
          setMsg(t("pi_test_claim_already"));
          return;
        }
        if (data.code === "no_pi_uid") {
          setMsg(t("pi_test_claim_need_pi_link"));
          return;
        }
        if (data.code === "wallet_seed") {
          setMsg(t("pi_test_claim_wallet_not_ready"));
          return;
        }
        setMsg(data.message ?? t("pi_test_claim_failed"));
        return;
      }
      if (!res.ok) {
        if (data.code === "no_pi_uid") {
          setMsg(t("pi_test_claim_need_pi_link"));
          return;
        }
        if (data.code === "wallet_seed") {
          setMsg(t("pi_test_claim_wallet_not_ready"));
          return;
        }
        const detail =
          typeof data.message === "string" && data.message.trim()
            ? data.message.trim()
            : null;
        setMsg(detail ?? t("pi_test_claim_failed"));
        return;
      }
      setOk(true);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : t("pi_test_claim_failed"));
    } finally {
      setBusy(false);
    }
  }, [t]);

  if (!visible) {
    return null;
  }

  return (
    <section className="fd-card mt-3 overflow-hidden border border-emerald-200/80 p-4 dark:border-emerald-900/50">
      <div className="flex items-start gap-3">
        <span className="relative h-12 w-12 shrink-0 overflow-hidden rounded-full ring-2 ring-emerald-300/80 shadow-md">
          <Image
            src="/assets/crypto/pi.png"
            alt=""
            width={48}
            height={48}
            className="object-cover"
          />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-[color:var(--fd-text)]">
            {t("pi_test_claim_title")}
          </p>
          <p className="mt-1 text-[11px] leading-snug text-[color:var(--fd-muted)]">
            {t("pi_test_claim_hint")}
          </p>
        </div>
      </div>

      {msg ? (
        <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-800 dark:bg-rose-950/40 dark:text-rose-200">
          {msg}
        </p>
      ) : null}
      {ok ? (
        <p className="mt-3 rounded-xl bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100">
          {t("pi_test_claim_success")}
        </p>
      ) : null}

      {!canClaim && !busy ? (
        <p className="mt-3 text-xs leading-snug text-amber-900 dark:text-amber-200">
          {t("pi_test_claim_pi_browser_only")}
        </p>
      ) : null}

      <button
        type="button"
        disabled={busy || ok}
        onClick={() => void claim()}
        className="mt-4 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-700 to-teal-800 px-4 text-sm font-bold text-white shadow-md disabled:opacity-50 active:scale-[0.99]"
      >
        <Image src="/assets/crypto/pi.png" alt="" width={22} height={22} className="rounded-full" />
        {busy ? t("pi_pay_busy") : t("pi_test_claim_cta", { amount })}
      </button>
    </section>
  );
}