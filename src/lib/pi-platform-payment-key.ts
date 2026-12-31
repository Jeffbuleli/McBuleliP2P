import { eq } from "drizzle-orm";
import { getDb, piPlatformPayments } from "@/db";
import {
  getPiNetworkApiKeyForSandbox,
  piSandboxFromMeta,
} from "@/lib/pi-network-env";

/**
 * Chooses Mainnet vs Testnet Pi Platform server API key from the `pi_platform_payments`
 * row created by `/api/payments/pi/u2a/init` (metadata includes `piSandbox` when applicable).
 */
export async function resolvePiPlatformApiKeyForPaymentId(
  paymentId: string,
  sandboxHint?: boolean,
): Promise<{ apiKey: string; sandbox: boolean }> {
  const db = getDb();
  const [row] = await db
    .select({ meta: piPlatformPayments.meta })
    .from(piPlatformPayments)
    .where(eq(piPlatformPayments.paymentId, paymentId))
    .limit(1);
  const fromMeta = piSandboxFromMeta(row?.meta ?? null);
  const sandbox =
    sandboxHint === true ? true : sandboxHint === false ? false : fromMeta;
  return { apiKey: getPiNetworkApiKeyForSandbox(sandbox), sandbox };
}
