/** Client-safe - detect raw Binance API text that must not be shown to end users. */
export function isTechnicalBinanceMessage(msg: string): boolean {
  const m = msg.trim();
  if (!m) return false;
  if (m.startsWith("Binance HTTP")) return true;
  if (m.startsWith("{") && m.includes('"code"')) return true;
  if (m.includes("-2015")) return true;
  if (/invalid api-key/i.test(m)) return true;
  if (/BINANCE_WALLET_/i.test(m)) return true;
  if (/\/sapi\/.*capital/i.test(m)) return true;
  if (/binance (refused|rejected)/i.test(m)) return true;
  return false;
}

/** Ops/config i18n codes - only for superadmin UI. */
export function isAdminOnlyWalletErrorCode(code: string): boolean {
  return code.trim().startsWith("wallet_binance_");
}
