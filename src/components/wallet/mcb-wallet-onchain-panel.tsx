"use client";

import Link from "next/link";
import { useState } from "react";
import type { Messages } from "@/i18n/messages";
import { interpolate } from "@/i18n/messages";
import { McbCopyField } from "@/components/wallet/mcb-copy-field";
import { McbUnitBadge } from "@/components/wallet/mcb-unit-badge";
import { formatMcbUtilityAmount } from "@/lib/mcb-utility-config";
import { PI_MCB_ASSET_CODE } from "@/lib/pi-mcb-public";
import { truncateMiddle } from "@/lib/truncate-middle";

type WithdrawConfig = {
  enabled: boolean;
  minMcb: number;
  maxPerTxMcb: number;
  maxPerDayMcb: number;
};

type DepositConfig = {
  enabled: boolean;
  minMcb: number;
  treasuryG: string | null;
};

type ActiveWithdrawal = {
  amountMcb: number;
  status: string;
  createdAt: string;
};

function StepRow({
  done,
  active,
  label,
}: {
  done: boolean;
  active: boolean;
  label: string;
}) {
  return (
    <li className="flex gap-3">
      <span
        className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
          done
            ? "bg-emerald-600 text-white"
            : active
              ? "bg-[color:var(--fd-primary)] text-white animate-pulse"
              : "bg-stone-200 text-stone-500"
        }`}
        aria-hidden
      >
        {done ? "✓" : "·"}
      </span>
      <span
        className={`text-xs leading-relaxed ${
          active || done ? "font-medium text-[color:var(--fd-text)]" : "text-[color:var(--fd-muted)]"
        }`}
      >
        {label}
      </span>
    </li>
  );
}

export function McbWalletOnchainPanel({
  t,
  piWallet,
  piWalletDraft,
  setPiWalletDraft,
  onSavePiWallet,
  piWalletBusy,
  piWalletOk,
  issuerG,
  deposit,
  withdraw,
  withdrawAmount,
  setWithdrawAmount,
  withdrawErr,
  withdrawBusy,
  onWithdrawSubmit,
  withdrawJustCompleted,
  onDismissWithdrawDone,
}: {
  t: (k: keyof Messages) => string;
  piWallet: string | null | undefined;
  piWalletDraft: string;
  setPiWalletDraft: (v: string) => void;
  onSavePiWallet: () => void;
  piWalletBusy: boolean;
  piWalletOk: boolean;
  issuerG: string;
  deposit?: { config: DepositConfig };
  withdraw?: {
    config: WithdrawConfig;
    pending: ActiveWithdrawal | null;
  };
  withdrawAmount: string;
  setWithdrawAmount: (v: string) => void;
  withdrawErr: string | null;
  withdrawBusy: boolean;
  onWithdrawSubmit: (e: React.FormEvent) => void;
  withdrawJustCompleted: { amountMcb: number } | null;
  onDismissWithdrawDone: () => void;
}) {
  const [showPiEdit, setShowPiEdit] = useState(!piWallet);
  const hasPi = Boolean(piWallet?.trim());

  const pending = withdraw?.pending ?? null;
  const isProcessing =
    pending?.status === "processing" || pending?.status === "pending";

  const showWithdrawProgress = Boolean(withdrawJustCompleted) || (pending && isProcessing);
  const progressAmount =
    withdrawJustCompleted?.amountMcb ?? pending?.amountMcb ?? 0;
  const allStepsDone = Boolean(withdrawJustCompleted);

  return (
    <section className="fd-card space-y-4 p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-[color:var(--fd-text)]">
            {t("points_mcb_onchain_title")}
          </h2>
          <p className="mt-1 text-[11px] leading-relaxed text-[color:var(--fd-muted)]">
            {t("points_mcb_onchain_sub")}
          </p>
        </div>
        <Link
          href="/help/mcb-pi"
          className="shrink-0 text-[11px] font-bold text-[color:var(--fd-primary)] underline underline-offset-2"
        >
          {t("points_mcb_help_link")}
        </Link>
      </div>

      <div className="rounded-xl border border-[color:var(--fd-border)] bg-[color:var(--fd-surface)]/80 p-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-bold text-[color:var(--fd-text)]">
            {t("points_mcb_pi_address_short")}
          </p>
          {hasPi && !showPiEdit ? (
            <button
              type="button"
              className="text-[10px] font-bold text-[color:var(--fd-primary)]"
              onClick={() => setShowPiEdit(true)}
            >
              {t("points_mcb_edit")}
            </button>
          ) : null}
        </div>
        {hasPi && !showPiEdit ? (
          <p className="mt-1 font-mono text-[11px] text-[color:var(--fd-muted)]" title={piWallet ?? ""}>
            {truncateMiddle(piWallet ?? "")}
          </p>
        ) : (
          <div className="mt-2 space-y-2">
            <input
              type="text"
              className="fd-input w-full font-mono text-xs"
              value={piWalletDraft}
              onChange={(e) => setPiWalletDraft(e.target.value)}
              placeholder="G…"
              spellCheck={false}
              autoCapitalize="none"
            />
            <button
              type="button"
              disabled={piWalletBusy || piWalletDraft.trim().length < 56}
              onClick={onSavePiWallet}
              className="rounded-full bg-[color:var(--fd-primary)] px-4 py-1.5 text-[11px] font-bold text-white disabled:opacity-40"
            >
              {piWalletOk ? t("points_pi_wallet_saved") : t("points_pi_wallet_save")}
            </button>
          </div>
        )}
      </div>

      <p className="rounded-lg border border-[color:var(--fd-border)] bg-[color:var(--fd-surface)]/60 px-3 py-2 text-[11px] leading-relaxed text-[color:var(--fd-muted)]">
        {t("points_mcb_inapp_send_hint")}{" "}
        <Link
          href="/app/wallet/transfer?asset=MCB"
          className="font-bold text-[color:var(--fd-primary)] underline underline-offset-2"
        >
          {t("points_mcb_inapp_send_link")}
        </Link>
      </p>

      {deposit ? (
        <div className="rounded-xl border border-sky-200/80 bg-sky-50/50 p-3">
          <h3 className="text-xs font-bold text-sky-950">{t("points_mcb_deposit_title")}</h3>
          {deposit.config.enabled && deposit.config.treasuryG && hasPi ? (
            <div className="mt-3 space-y-3">
              <p className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] font-medium leading-snug text-amber-950">
                {t("points_mcb_deposit_dest_warn")}
              </p>
              <div>
                <p className="text-[11px] font-bold text-emerald-900">
                  {t("points_mcb_deposit_copy_dest")}
                </p>
                <div className="mt-1.5">
                  <McbCopyField
                    value={deposit.config.treasuryG}
                    copyLabel={t("points_mcb_copy")}
                    copiedLabel={t("points_mcb_copied")}
                    variant="treasury"
                  />
                </div>
              </div>
              <ol className="list-none space-y-1.5 p-0 text-[11px] text-sky-900">
                <li>{t("points_mcb_deposit_step1_short")}</li>
                <li>
                  {interpolate(t("points_mcb_deposit_step2_short"), {
                    code: PI_MCB_ASSET_CODE,
                  })}
                </li>
                <li>{t("points_mcb_deposit_step3_short")}</li>
              </ol>
              <details className="rounded-lg border border-sky-200/60 bg-white/60 px-2.5 py-2">
                <summary className="cursor-pointer text-[10px] font-bold text-sky-900">
                  {t("points_mcb_deposit_issuer_summary")}
                </summary>
                <p className="mt-2 text-[10px] leading-relaxed text-sky-800">
                  {t("points_mcb_deposit_issuer_help")}
                </p>
                <div className="mt-2">
                  <McbCopyField
                    value={issuerG}
                    copyLabel={t("points_mcb_copy")}
                    copiedLabel={t("points_mcb_copied")}
                  />
                </div>
              </details>
              <p className="text-[10px] text-sky-800/90">
                {interpolate(t("points_mcb_deposit_foot_short"), {
                  min: formatMcbUtilityAmount(deposit.config.minMcb),
                })}
              </p>
            </div>
          ) : !hasPi ? (
            <p className="mt-2 text-[11px] text-sky-900">{t("points_mcb_deposit_no_wallet")}</p>
          ) : (
            <p className="mt-2 text-[11px] text-sky-900">{t("points_mcb_deposit_disabled")}</p>
          )}
        </div>
      ) : null}

      {withdraw ? (
        <div className="rounded-xl border border-amber-200/80 bg-amber-50/40 p-3">
          <h3 className="text-xs font-bold text-amber-950">{t("points_mcb_withdraw_title")}</h3>
          {showWithdrawProgress ? (
            <div className="mt-3 space-y-3">
              <p className="flex items-center gap-2 text-sm font-bold tabular-nums text-amber-950">
                {formatMcbUtilityAmount(progressAmount)}
                <McbUnitBadge className="h-5 w-5" />
              </p>
              <ul className="space-y-2">
                <StepRow done active={false} label={t("points_mcb_withdraw_step_requested")} />
                <StepRow
                  done={allStepsDone || pending?.status === "processing"}
                  active={!allStepsDone && pending?.status === "pending"}
                  label={
                    allStepsDone
                      ? t("points_mcb_withdraw_step_sent")
                      : pending?.status === "processing"
                        ? t("points_mcb_withdraw_step_sending")
                        : t("points_mcb_withdraw_step_queued")
                  }
                />
                <StepRow
                  done={allStepsDone}
                  active={!allStepsDone && pending?.status === "processing"}
                  label={t("points_mcb_withdraw_step_wallet")}
                />
              </ul>
              {allStepsDone ? (
                <>
                  <p className="text-[11px] font-medium text-emerald-800">
                    {t("points_mcb_withdraw_done_banner")}
                  </p>
                  <button
                    type="button"
                    onClick={onDismissWithdrawDone}
                    className="w-full rounded-full border border-amber-300 bg-white px-4 py-2 text-xs font-bold text-amber-950"
                  >
                    {t("points_mcb_withdraw_done_ok")}
                  </button>
                </>
              ) : (
                <p className="text-[10px] text-amber-900/80">
                  {t("points_mcb_withdraw_progress_hint")}
                </p>
              )}
            </div>
          ) : withdraw.config.enabled && hasPi ? (
            <form onSubmit={onWithdrawSubmit} className="mt-3 space-y-2">
              <label className="block text-[11px] font-semibold text-amber-950">
                {t("points_mcb_withdraw_amount_short")}
                <input
                  type="text"
                  inputMode="decimal"
                  className="fd-input mt-1 w-full font-mono text-sm"
                  value={withdrawAmount}
                  onChange={(e) => setWithdrawAmount(e.target.value)}
                  placeholder={formatMcbUtilityAmount(withdraw.config.minMcb)}
                />
              </label>
              {withdrawErr ? (
                <p className="text-[11px] font-medium text-rose-700">{withdrawErr}</p>
              ) : null}
              <button
                type="submit"
                disabled={withdrawBusy || withdrawAmount.trim().length < 1}
                className="w-full rounded-full bg-amber-900 px-4 py-2 text-xs font-bold text-white disabled:opacity-40"
              >
                {t("points_mcb_withdraw_submit")}
              </button>
              <p className="text-[10px] text-amber-900/75">
                {interpolate(t("points_mcb_withdraw_foot_short"), {
                  maxDay: formatMcbUtilityAmount(withdraw.config.maxPerDayMcb),
                })}
              </p>
              <p className="text-[10px] leading-relaxed text-amber-900/70">
                {t("points_mcb_withdraw_limit_why")}
              </p>
            </form>
          ) : !hasPi ? (
            <p className="mt-2 text-[11px] text-amber-950">{t("points_mcb_withdraw_err_no_wallet")}</p>
          ) : (
            <p className="mt-2 text-[11px] text-amber-950">{t("points_mcb_withdraw_disabled")}</p>
          )}
        </div>
      ) : null}
    </section>
  );
}