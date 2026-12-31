/** Fixed U2A amount for Pi Testnet donate (Pi Browser checklist). */
export function piTestnetDonateAmount(): number {
  const raw =
    typeof process !== "undefined"
      ? process.env.NEXT_PUBLIC_PI_TESTNET_DONATE_AMOUNT?.trim()
      : undefined;
  const n = raw ? Number(raw) : 1;
  return Number.isFinite(n) && n > 0 ? n : 1;
}

/** Temporary Mainnet portal checklist — remove after U2A success (see AGENTS.md McB Pi). */
export function piMainnetDonateEnabled(): boolean {
  return (
    typeof process !== "undefined" &&
    process.env.NEXT_PUBLIC_PI_MAINNET_DONATE_ENABLED === "1"
  );
}

export function piMainnetDonateAmount(): number {
  const raw =
    typeof process !== "undefined"
      ? process.env.NEXT_PUBLIC_PI_MAINNET_DONATE_AMOUNT?.trim()
      : undefined;
  const n = raw ? Number(raw) : 1;
  return Number.isFinite(n) && n > 0 ? n : 1;
}

export function shouldShowPiDonateWalletSection(sandboxPiSdk: boolean): boolean {
  if (sandboxPiSdk) return true;
  return piMainnetDonateEnabled();
}