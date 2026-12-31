/**
 * Pi Testnet McBuleli Frontend URLs on the same VPS image as Mainnet.
 * Client + server use these hosts to pick sandbox SDK and Testnet API keys.
 * See docs/mcb-pi-partition-vps.md (pi-test2 = portal Testnet app).
 */
export const MCBULELI_PI_TESTNET_HOSTS = [
  "pi-test2.mcbuleli.com",
  "pi-test.mcbuleli.com",
] as const;

export function normalizePiHost(hostnameOrHeader: string | null | undefined): string {
  return (hostnameOrHeader ?? "").split(":")[0].toLowerCase();
}

export function parsePiTestnetHostList(envValue: string | undefined): Set<string> {
  return new Set(
    (envValue ?? "")
      .split(",")
      .map((h) => h.trim().toLowerCase())
      .filter(Boolean),
  );
}

export function isMcBuleliPiTestnetHostname(hostnameOrHeader: string): boolean {
  const h = normalizePiHost(hostnameOrHeader);
  if (!h) return false;
  if ((MCBULELI_PI_TESTNET_HOSTS as readonly string[]).includes(h)) {
    return true;
  }
  return false;
}

/** Request `Host` or browser hostname matches Testnet app URL (built-in + optional env lists). */
export function isPiTestnetAppHost(
  hostnameOrHeader: string,
  options?: {
    /** Server: `PI_VALIDATION_KEY_TEST_HOSTS` (comma-separated). */
    serverExtraHosts?: string | undefined;
    /** Client build: `NEXT_PUBLIC_PI_TESTNET_HOSTS` (comma-separated). */
    publicExtraHosts?: string | undefined;
  },
): boolean {
  const h = normalizePiHost(hostnameOrHeader);
  if (!h) return false;
  if (isMcBuleliPiTestnetHostname(h)) return true;
  const extra = new Set<string>([
    ...parsePiTestnetHostList(options?.serverExtraHosts),
    ...parsePiTestnetHostList(options?.publicExtraHosts),
  ]);
  return extra.size > 0 && extra.has(h);
}