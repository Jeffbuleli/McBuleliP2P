import { hasBinanceWalletKeys, hasOkxKeys } from "@/lib/env";
import type { NetworkId } from "@/lib/networks";

export type UsdtWalletCex = "binance" | "okx";

/**
 * Which CEX runs USDT deposit/withdraw rails.
 * - `okx` - interim (works from US VPS; no BEP20)
 * - `binance` - after egress proxy / non-US IP
 * - `auto` - prefer OKX when keys exist, else Binance
 */
export function resolveUsdtWalletProvider(): UsdtWalletCex | null {
  const pref = (process.env.USDT_WALLET_PROVIDER ?? "auto").trim().toLowerCase();
  const hasB = hasBinanceWalletKeys();
  const hasO = hasOkxKeys();

  if (pref === "okx") return hasO ? "okx" : null;
  if (pref === "binance") return hasB ? "binance" : null;

  // auto (default): OKX first while Binance is geo-blocked from US VPS
  if (hasO) return "okx";
  if (hasB) return "binance";
  return null;
}

export function usdtNetworksForProvider(provider: UsdtWalletCex): NetworkId[] {
  if (provider === "okx") return ["TRC20", "ERC20"];
  return ["TRC20", "ERC20", "BEP20"];
}

export function isUsdtNetworkAllowed(
  provider: UsdtWalletCex,
  network: NetworkId,
): boolean {
  return usdtNetworksForProvider(provider).includes(network);
}

export function hasUsdtWalletProviderKeys(): boolean {
  return resolveUsdtWalletProvider() !== null;
}
