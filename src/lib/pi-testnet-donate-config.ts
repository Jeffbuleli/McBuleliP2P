/** Fixed U2A amount for Pi Testnet donate (Pi Browser checklist). */
export function piTestnetDonateAmount(): number {
  const raw =
    typeof process !== "undefined"
      ? process.env.NEXT_PUBLIC_PI_TESTNET_DONATE_AMOUNT?.trim()
      : undefined;
  const n = raw ? Number(raw) : 1;
  return Number.isFinite(n) && n > 0 ? n : 1;
}