"use client";

import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import type { NetworkId } from "@/lib/networks";
import { NetworkPicker } from "@/components/wallet/network-picker";
import { clientErrorText } from "@/lib/client-error-text";
import { formatAuthClientError } from "@/lib/format-auth-client-error";
import { useI18n } from "@/components/i18n-provider";
import { interpolate } from "@/i18n/messages";
import {
  EXTERNAL_WITHDRAW_FEE_PI,
  EXTERNAL_WITHDRAW_FEE_USDT,
} from "@/lib/withdraw-fees";
import { PI_MAIN_NETWORK_ID } from "@/lib/pi-constants";
import { ProcessingSheet } from "@/components/wallet/processing-sheet";
import { WalletAmountPresets } from "@/components/wallet/wallet-amount-presets";
import { WalletStepUpField } from "@/components/wallet/wallet-step-up-field";
import { WalletPasskeyStepUpButton } from "@/components/wallet/wallet-passkey-step-up-button";
import {
  FlowCard,
  FlowHubLink,
  FlowPrimaryBtn,
  WalletFlowShell,
} from "@/components/wallet/wallet-flow-shell";
import { withdrawalProgressSteps } from "@/lib/transaction-steps";
import { WithdrawalStatus } from "@/lib/status";

type WAsset = "USDT" | "PI";

export default function WithdrawPage() {
  const { t } = useI18n();
  const router = useRouter();
  const sp = useSearchParams();
  const assetParam = sp.get("asset");
  const assetLocked = assetParam === "USDT" || assetParam === "PI";
  const [wAsset, setWAsset] = useState<WAsset>(
    assetParam === "PI" ? "PI" : "USDT",
  );
  const [network, setNetwork] = useState<NetworkId>("TRC20");
  const [address, setAddress] = useState("");
  const [amount, setAmount] = useState("");
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [feeUsdt, setFeeUsdt] = useState(EXTERNAL_WITHDRAW_FEE_USDT);
  const [feePi, setFeePi] = useState(EXTERNAL_WITHDRAW_FEE_PI);
  const [minUsdt, setMinUsdt] = useState(5);
  const [isInternalUsdt, setIsInternalUsdt] = useState(false);
  const [processingOpen, setProcessingOpen] = useState(false);
  const [processingStatus, setProcessingStatus] = useState(WithdrawalStatus.PENDING_AGENT);
  const [successHint, setSuccessHint] = useState<string | null>(null);
  const [totpEnabled, setTotpEnabled] = useState(false);
  const [passkeyCount, setPasskeyCount] = useState(0);
  const [totpCode, setTotpCode] = useState("");
  const [stepUpViaPasskey, setStepUpViaPasskey] = useState(false);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [balanceNum, setBalanceNum] = useState<number | null>(null);
  const [usdtNetworks, setUsdtNetworks] = useState<NetworkId[]>([
    "TRC20",
    "ERC20",
    "BEP20",
  ]);

  useEffect(() => {
    const a = sp.get("asset");
    if (a === "PI" || a === "USDT") setWAsset(a);
  }, [sp]);

  useEffect(() => {
    void (async () => {
      try {
        const res = await fetch("/api/config/withdraw-fees");
        const data = await res.json();
        if (typeof data.feeUsdt === "number") setFeeUsdt(data.feeUsdt);
        if (typeof data.feePi === "number") setFeePi(data.feePi);
        if (typeof data.minNetUsdt === "number") setMinUsdt(data.minNetUsdt);
        if (Array.isArray(data.usdtNetworks) && data.usdtNetworks.length) {
          const nets = (data.usdtNetworks as NetworkId[]).filter(
            (n): n is NetworkId =>
              n === "TRC20" || n === "ERC20" || n === "BEP20",
          );
          if (nets.length) {
            setUsdtNetworks(nets);
            if (!nets.includes(network)) setNetwork(nets[0]!);
          }
        }
      } catch {
        /* defaults */
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load once
  }, []);

  useEffect(() => {
    let cancelled = false;
    void fetch(`/api/wallet/${wAsset}/activity?page=1&pageSize=10`, { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        if (cancelled) return;
        const raw = data?.balance?.amount;
        const n = typeof raw === "string" ? Number(raw) : typeof raw === "number" ? raw : NaN;
        setBalanceNum(Number.isFinite(n) ? n : null);
      })
      .catch(() => {
        if (!cancelled) setBalanceNum(null);
      });
    return () => {
      cancelled = true;
    };
  }, [wAsset]);

  useEffect(() => {
    if (wAsset !== "USDT") return;
    const trimmed = address.trim();
    if (trimmed.length < 10) {
      setIsInternalUsdt(false);
      setFeeUsdt(EXTERNAL_WITHDRAW_FEE_USDT);
      return;
    }
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const qs = new URLSearchParams({
            network,
            address: trimmed,
          });
          const res = await fetch(`/api/config/withdraw-quote?${qs}`);
          if (!res.ok) return;
          const data = await res.json();
          if (typeof data.userFeeUsdt === "number") setFeeUsdt(data.userFeeUsdt);
          if (typeof data.minNetUsdt === "number") setMinUsdt(data.minNetUsdt);
          if (typeof data.isInternal === "boolean") setIsInternalUsdt(data.isInternal);
        } catch {
          /* keep previous quote */
        }
      })();
    }, 400);
    return () => window.clearTimeout(timer);
  }, [wAsset, network, address]);

  useEffect(() => {
    void (async () => {
      try {
        const res = await fetch("/api/auth/security");
        if (!res.ok) return;
        const data = await res.json();
        setTotpEnabled(Boolean(data.totpEnabled));
        setPasskeyCount(typeof data.passkeyCount === "number" ? data.passkeyCount : 0);
      } catch {
        /* optional */
      }
    })();
  }, []);

  const fee = wAsset === "PI" ? feePi : feeUsdt;
  const netNum = Number(amount);
  const totalDebit =
    Number.isFinite(netNum) && netNum > 0 ? netNum + fee : null;
  const unit = wAsset === "PI" ? "PI" : "USDT";
  const maxNet =
    balanceNum != null && balanceNum > fee ? Math.max(0, balanceNum - fee) : 0;

  const needsStepUp = totpEnabled || passkeyCount > 0;
  const stepUpReady =
    stepUpViaPasskey || (totpEnabled && totpCode.trim().length >= 6);

  function openConfirm() {
    setConfirmError(null);
    setTotpCode("");
    setStepUpViaPasskey(false);
    setShowConfirm(true);
  }

  async function submit() {
    setError(null);
    setConfirmError(null);
    setLoading(true);
    try {
      const body: Record<string, string> = {
        asset: wAsset,
        network: wAsset === "PI" ? PI_MAIN_NETWORK_ID : network,
        address,
        amount,
      };
      if (totpEnabled && totpCode.trim()) {
        body.totpCode = totpCode.trim();
      }

      const res = await fetch("/api/withdrawals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const code =
          typeof data === "object" && data && "message" in data
            ? String((data as { message?: unknown }).message ?? "")
            : "";
        const errCode =
          typeof data === "object" && data && "error" in data
            ? String((data as { error?: unknown }).error ?? "")
            : "";
        let msg = formatAuthClientError(data, t);
        if (code.startsWith("withdraw_")) {
          const vars: Record<string, string> = {
            min: String((data as { min?: number }).min ?? minUsdt),
            fee: String((data as { fee?: number }).fee ?? feeUsdt),
            networkFee: String((data as { networkFee?: number }).networkFee ?? ""),
          };
          msg = interpolate(t(code as Parameters<typeof t>[0]), vars);
        }
        const keepModal =
          errCode === "step_up_required" ||
          errCode === "totp_required" ||
          errCode === "totp_invalid" ||
          errCode === "passkey_invalid" ||
          errCode === "passkey_not_found" ||
          errCode === "challenge_expired";
        if (keepModal) {
          setConfirmError(msg);
        } else {
          setError(msg);
          setShowConfirm(false);
        }
        return;
      }
      setShowConfirm(false);
      setTotpCode("");
      setStepUpViaPasskey(false);
      const status =
        typeof data.withdrawal?.status === "string"
          ? data.withdrawal.status
          : WithdrawalStatus.PENDING_AGENT;
      setProcessingStatus(status);
      setSuccessHint(
        typeof data.message === "string"
          ? clientErrorText(t, data.message)
          : null,
      );
      setProcessingOpen(true);
      window.setTimeout(() => {
        router.push("/app/wallet/history");
        router.refresh();
      }, 2200);
    } finally {
      setLoading(false);
    }
  }

  const addrOk =
    wAsset === "PI"
      ? address.trim().length >= 20
      : address.trim().length >= 10;

  const feeNote =
    wAsset === "USDT"
      ? isInternalUsdt
        ? interpolate(t("fee_note_internal"), {
            fee: String(feeUsdt),
            min: String(minUsdt),
          })
        : interpolate(t("fee_note"), { fee: String(feeUsdt), min: String(minUsdt) })
      : interpolate(t("fee_note_asset"), {
          fee: String(feePi),
          min: "0",
          unit: "PI",
        });

  return (
    <WalletFlowShell
      title={t("withdraw_title")}
      subtitle={
        assetLocked
          ? wAsset === "USDT"
            ? t("deposit_step_usdt_network")
            : t("deposit_network_pi_main")
          : t("withdraw_pick_asset")
      }
    >
      {!assetLocked ? (
        <FlowCard>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setWAsset("USDT")}
              className={`flex flex-col items-center gap-1.5 rounded-xl p-3 transition ${
                wAsset === "USDT"
                  ? "bg-emerald-50 ring-2 ring-[color:var(--fd-primary)]"
                  : "bg-stone-50"
              }`}
            >
              <Image src="/assets/crypto/usdt.png" alt="" width={40} height={40} className="rounded-full" />
              <span className="text-xs font-bold">USDT</span>
              <span className="text-center text-[9px] text-[color:var(--fd-muted)]">
                {t("asset_usdt_full")}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setWAsset("PI")}
              className={`flex flex-col items-center gap-1.5 rounded-xl p-3 transition ${
                wAsset === "PI" ? "bg-violet-50 ring-2 ring-violet-500" : "bg-stone-50"
              }`}
            >
              <Image src="/assets/crypto/pi.png" alt="" width={40} height={40} className="rounded-full" />
              <span className="text-xs font-bold">Pi</span>
              <span className="text-center text-[9px] text-[color:var(--fd-muted)]">
                {t("asset_pi_network")}
              </span>
            </button>
          </div>
        </FlowCard>
      ) : null}

      {wAsset === "USDT" ? (
        <div className={assetLocked ? "" : "mt-3"}>
          <NetworkPicker
            label={t("deposit_step_usdt_network")}
            value={network}
            onChange={setNetwork}
            networks={usdtNetworks}
          />
        </div>
      ) : (
        <p className="mt-3 text-center text-xs font-semibold text-violet-800">
          {t("deposit_network_pi_main")}
        </p>
      )}

      <FlowCard className="mt-3 space-y-3">
        <label className="block">
          <span className="text-xs font-bold uppercase text-[color:var(--fd-muted)]">
            {wAsset === "PI" ? t("withdraw_addr_pi_ph") : t("withdraw_addr")}
          </span>
          <input
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-[color:var(--fd-border)] bg-white px-3 py-2.5 font-mono text-sm outline-none focus:ring-2 focus:ring-[color:var(--fd-primary)]/30"
            placeholder={wAsset === "PI" ? t("withdraw_addr_pi_ph") : "0x… / T…"}
            autoComplete="off"
          />
        </label>
        {wAsset === "USDT" && isInternalUsdt ? (
          <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs leading-relaxed text-emerald-900">
            {t("withdraw_internal_detected")}
          </p>
        ) : null}
        <label className="block">
          <span className="text-xs font-bold uppercase text-[color:var(--fd-muted)]">
            {wAsset === "PI" ? t("withdraw_amt_pi") : t("withdraw_amt")}
          </span>
          <input
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            inputMode="decimal"
            className="mt-1.5 w-full rounded-xl border border-[color:var(--fd-border)] bg-white px-3 py-2.5 text-lg font-bold tabular-nums outline-none focus:ring-2 focus:ring-[color:var(--fd-primary)]/30"
            placeholder="0"
          />
          <WalletAmountPresets
            availableMax={maxNet}
            onPick={setAmount}
            disabled={loading}
          />
          <p className="mt-1 text-[10px] text-[color:var(--fd-muted)]">{feeNote}</p>
        </label>
      </FlowCard>

      {error ? (
        <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-900">{error}</p>
      ) : null}

      <FlowPrimaryBtn
        disabled={!amount || Number(amount) <= 0 || !addrOk || loading}
        onClick={openConfirm}
      >
        {t("withdraw_review")}
      </FlowPrimaryBtn>

      {showConfirm ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center">
          <div className="w-full max-w-md rounded-2xl bg-[color:var(--fd-card)] p-5 shadow-xl">
            <p className="text-lg font-bold text-[color:var(--fd-text)]">{t("withdraw_review")}</p>
            <div className="mt-4 space-y-2 text-sm text-[color:var(--fd-muted)]">
              <p>
                <strong className="text-[color:var(--fd-text)]">{wAsset}</strong>
                {wAsset === "USDT" ? ` · ${network}` : ` · ${t("deposit_network_pi_main")}`}
              </p>
              <p className="break-all font-mono text-xs">{address.trim()}</p>
              {totalDebit != null ? (
                <p className="font-bold tabular-nums text-[color:var(--fd-text)]">
                  {interpolate(t("withdraw_confirm_debit"), {
                    net: amount,
                    total: String(totalDebit),
                    unit,
                  })}
                </p>
              ) : null}
            </div>
            {needsStepUp ? (
              <div className="mt-3">
                {passkeyCount > 0 ? (
                  <WalletPasskeyStepUpButton
                    verified={stepUpViaPasskey}
                    onVerified={() => {
                      setStepUpViaPasskey(true);
                      setConfirmError(null);
                    }}
                    onError={setConfirmError}
                    disabled={loading}
                  />
                ) : null}
                {totpEnabled ? (
                  <>
                    {passkeyCount > 0 ? (
                      <p className="mt-2 text-center text-[10px] font-semibold uppercase tracking-wide text-[color:var(--fd-muted)]">
                        {t("withdraw_step_up_or")}
                      </p>
                    ) : null}
                    <WalletStepUpField value={totpCode} onChange={setTotpCode} />
                  </>
                ) : null}
              </div>
            ) : null}
            {confirmError ? (
              <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-900">
                {confirmError}
              </p>
            ) : null}
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowConfirm(false);
                  setConfirmError(null);
                  setTotpCode("");
                  setStepUpViaPasskey(false);
                }}
                className="min-h-[48px] rounded-xl border border-[color:var(--fd-border)] font-semibold"
              >
                {t("back")}
              </button>
              <button
                type="button"
                disabled={loading || (needsStepUp && !stepUpReady)}
                onClick={() => void submit()}
                className="min-h-[48px] rounded-xl bg-[color:var(--fd-primary)] font-bold text-white disabled:opacity-50"
              >
                {loading ? "…" : t("withdraw_confirm")}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <FlowHubLink label={t("wallet_title")} />

      <ProcessingSheet
        open={processingOpen}
        title={t("withdraw_title")}
        subtitle={successHint ?? undefined}
        steps={withdrawalProgressSteps(processingStatus)}
        onClose={() => setProcessingOpen(false)}
      />
    </WalletFlowShell>
  );
}
