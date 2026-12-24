import type { Messages } from "@/i18n/messages";
import {
  isAdminOnlyWalletErrorCode,
  isTechnicalBinanceMessage,
} from "@/lib/binance-error-display";
import { clientErrorText } from "@/lib/client-error-text";

/** Map raw withdrawal/deposit failure strings to user-facing i18n (no JSON). */
export function formatWalletFailureReason(
  t: (k: keyof Messages, vars?: Record<string, string | number>) => string,
  raw: string | null | undefined,
  opts?: { revealAdminDetail?: boolean },
): string | null {
  if (!raw?.trim()) return null;
  const msg = raw.trim();
  const reveal = opts?.revealAdminDetail === true;

  if (isAdminOnlyWalletErrorCode(msg)) {
    if (reveal) return clientErrorText(t, msg);
    return t("wallet_withdraw_provider_error");
  }

  if (isTechnicalBinanceMessage(msg)) {
    if (
      msg.includes("-4028") ||
      msg.includes("031035") ||
      msg.toLowerCase().includes("greater than the transaction fee")
    ) {
      return t("withdraw_error_amount_vs_network_fee");
    }
    if (reveal) return msg.slice(0, 800);
    return t("wallet_withdraw_provider_error");
  }

  if (
    msg.startsWith("withdraw_") ||
    msg.startsWith("wallet_") ||
    msg.startsWith("deposit_")
  ) {
    return clientErrorText(t, msg);
  }

  if (msg.length > 160) {
    return reveal ? msg.slice(0, 800) : t("wallet_withdraw_provider_error");
  }

  // Unknown provider prose - keep generic for end users.
  if (!reveal && /binance|api-key|whitelist|sapi/i.test(msg)) {
    return t("wallet_withdraw_provider_error");
  }

  return msg;
}

/** Sanitize stored failure reasons before returning them on user APIs. */
export function publicWalletFailureReason(
  raw: string | null | undefined,
  isSuperAdmin: boolean,
): string | null {
  if (!raw?.trim()) return null;
  const msg = raw.trim();
  if (isSuperAdmin) return msg.slice(0, 1000);
  if (isAdminOnlyWalletErrorCode(msg) || isTechnicalBinanceMessage(msg)) {
    return "wallet_withdraw_provider_error";
  }
  if (
    msg.startsWith("withdraw_") ||
    msg.startsWith("deposit_") ||
    (msg.startsWith("wallet_") && !isAdminOnlyWalletErrorCode(msg))
  ) {
    return msg;
  }
  if (/binance|api-key|whitelist|sapi/i.test(msg) || msg.length > 160) {
    return "wallet_withdraw_provider_error";
  }
  return msg;
}
