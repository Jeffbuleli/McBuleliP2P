"use client";

import Image from "next/image";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useI18n } from "@/components/i18n-provider";
import {
  canUsePiSdkAuth,
  isPiBrowser,
  resolvePiSdkSandbox,
} from "@/lib/pi-browser";
import { piTestnetDonateAmount } from "@/lib/pi-testnet-donate-config";
import { runPiU2APayment } from "@/lib/pi-u2a-payment-client";

export function PiTestDonateSection() {
  const { t } = useI18n();
  const amount = useMemo(() => piTestnetDonateAmount(), []);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const [testnetPi, setTestnetPi] = useState(false);

  useEffect(() => {
    setTestnetPi(resolvePiSdkSandbox());
  }, []);

  const canPay = typeof window !== "undefined" && (canUsePiSdkAuth() || isPiBrowser());

  const donate = useCallback(async () => {
    setMsg(null);
    setOk(false);
    setBusy(true);
    try {
      const memo = t("pi_test_donate_memo");
      const result = await runPiU2APayment({
        amount,
        memo,
        action: "pi_test_donate",
        metadata: { product: "pi_testnet_donate" },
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
      setMsg(result.message ?? t("pi_pay_failed"));
    } catch (e) {
      setMsg(e instanceof Error ? e.message : t("pi_pay_failed"));
    } finally {
      setBusy(false);
    }
  }, [amount, t]);

  if (!testnetPi) {
    return null;
  }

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
            {t("pi_test_donate_title")}
          </p>
          <p className="mt-1 text-[11px] leading-snug text-[color:var(--fd-muted)]">
            {t("pi_test_donate_hint")}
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
          {t("pi_test_donate_pi_browser_only")}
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
          : t("pi_test_donate_cta", { amount })}
      </button>
    </section>
  );
}