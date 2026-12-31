/** App → user Test-π claim (Pi portal A2U checklist). */
export function piTestnetClaimAmount(): number {
  const raw =
    typeof process !== "undefined"
      ? process.env.NEXT_PUBLIC_PI_TESTNET_CLAIM_AMOUNT?.trim()
      : undefined;
  const n = raw ? Number(raw) : 1;
  return Number.isFinite(n) && n > 0 ? n : 1;
}

export function piTestnetClaimEnabled(): boolean {
  return (
    typeof process !== "undefined" &&
    process.env.NEXT_PUBLIC_PI_TESTNET_CLAIM_ENABLED === "1"
  );
}

export function shouldShowPiTestnetClaimSection(sandboxPiSdk: boolean): boolean {
  if (!sandboxPiSdk) return false;
  return piTestnetClaimEnabled();
}