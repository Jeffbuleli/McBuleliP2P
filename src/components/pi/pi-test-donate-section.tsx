"use client";

import Image from "next/image";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useI18n } from "@/components/i18n-provider";
import {
  canUsePiSdkAuth,
  isPiBrowser,
  resolvePiSdkSandbox,
} from "@/lib/pi-browser";
import {
  piMainnetDonateAmount,
  piTestnetDonateAmount,
  shouldShowPiDonateWalletSection,
} from "@/lib/pi-testnet-donate-config";
import { runPiU2APayment } from "@/lib/pi-u2a-payment-client";

export function PiTestDonateSection() {
  const { t } = useI18n();
  const [sandboxPi, setSandboxPi] = useState(false);
  const [visible, setVisible] = useState(false);
  const amount = useMemo(
    () => (sandboxPi ? piTestnetDonateAmount() : piMainnetDonateAmount()),
    [sandboxPi],
  );
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [ok, setOk] = useState(false);

  useEffect(() => {
    const sandbox = resolvePiSdkSandbox();
    setSandboxPi(sandbox);
    setVisible(shouldShowPiDonateWalletSection(sandbox));
  }, []);

  const canPay = typeof window !== "undefined" && (canUsePiSdkAuth() || isPiBrowser());

  const donate = useCallback(async () => {
    setMsg(null);
    setOk(false);
    setBusy(true);
    try {
      const memo = sandboxPi ? t("pi_test_donate_memo") : t("pi_mainnet_donate_memo");
      const action = sandboxPi ? "pi_test_donate" : "pi_mainnet_donate";
      const result = await runPiU2APayment({
        amount,
        memo,
        action,
        metadata: {
          product: sandboxPi ? "pi_testnet_donate" : "pi_mainnet_donate",
        },
      });
      if (result.ok) {
        setOk(true);
        return;
      }
      if (result.code === "no_sdk") {
        setMsg(t("pi_pay_no_sdk"));
        return;
      }
      if (result.code === "cancelled") {
        setMsg(t("pi_pay_cancelled"));
        return;
      }
      if (result.code === "timeout") {
        setMsg(t("pi_pay_timeout"));
        return;
      }
      setMsg(result.message ?? t("pi_pay_failed"));
    } catch (e) {
      setMsg(e instanceof Error ? e.message : t("pi_pay_failed"));
    } finally {
      setBusy(false);
    }
  }, [amount, sandboxPi, t]);

  if (!visible) {
    return null;
  }

  const titleKey = sandboxPi ? "pi_test_donate_title" : "pi_mainnet_donate_title";
  const hintKey = sandboxPi ? "pi_test_donate_hint" : "pi_mainnet_donate_hint";
  const ctaKey = sandboxPi ? "pi_test_donate_cta" : "pi_mainnet_donate_cta";
  const browserOnlyKey = sandboxPi
    ? "pi_test_donate_pi_browser_only"
    : "pi_mainnet_donate_pi_browser_only";

  return (
    <section className="fd-card mt-4 overflow-hidden p-4">
      <div className="flex items-start gap-3">
        <span className="relative h-12 w-12 shrink-0 overflow-hidden rounded-full ring-2 ring-amber-200/80 shadow-md">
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
            {t(titleKey)}
          </p>
          <p className="mt-1 text-[11px] leading-snug text-[color:var(--fd-muted)]">
            {t(hintKey)}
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
          {t("pi_pay_success")}
        </p>
      ) : null}

      {!canPay && !busy ? (
        <p className="mt-3 text-xs leading-snug text-amber-900 dark:text-amber-200">
          {t(browserOnlyKey)}
        </p>
      ) : null}

      <button
        type="button"
        disabled={busy || ok}
        onClick={() => void donate()}
        className="mt-4 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-violet-700 to-purple-800 px-4 text-sm font-bold text-white shadow-md disabled:opacity-50 active:scale-[0.99]"
      >
        <Image src="/assets/crypto/pi.png" alt="" width={22} height={22} className="rounded-full" />
        {busy
          ? t("pi_pay_busy")
          : t(ctaKey, { amount })}
      </button>
    </section>
  );
}