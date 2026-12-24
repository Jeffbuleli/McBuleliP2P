import { hasBinanceWalletKeys, hasOkxKeys } from "@/lib/env";
import {
  fetchPlatformBinanceApiRestrictions,
  probePlatformBinanceSpot,
} from "@/lib/binance";
import {
  binanceWalletApiBase,
  binanceWalletEnvironment,
  binanceWalletPortalLabel,
} from "@/lib/binance-wallet-config";
import { isPiManualDepositEnabled } from "@/lib/pi-receive-address";
import {
  resolveUsdtWalletProvider,
  usdtNetworksForProvider,
  type UsdtWalletCex,
} from "@/lib/usdt-wallet-provider";
import type { NetworkId } from "@/lib/networks";

export type WalletRailsSnapshot = {
  /** True when any USDT CEX rail is configured (Binance and/or OKX). */
  usdtEnabled: boolean;
  usdtProvider: UsdtWalletCex | null;
  usdtNetworks: NetworkId[];
  usdtBinance: boolean;
  usdtOkx: boolean;
  piManual: boolean;
  binanceEnv: "demo" | "live" | null;
  binancePortal: string | null;
  binanceApiBase: string | null;
  binanceSpotOk: boolean | null;
  binanceEnableWithdrawals: boolean | null;
  binanceEnableReading: boolean | null;
  binanceIpRestrict: boolean | null;
  /** Keys present but wallet/deposit API not verified (IP, permissions, demo vs live). */
  usdtBinanceNeedsSetup: boolean;
};

export async function getWalletRailsSnapshot(): Promise<WalletRailsSnapshot> {
  const usdtBinance = hasBinanceWalletKeys();
  const usdtOkx = hasOkxKeys();
  const usdtProvider = resolveUsdtWalletProvider();
  const usdtEnabled = usdtProvider !== null;
  const usdtNetworks = usdtProvider
    ? usdtNetworksForProvider(usdtProvider)
    : [];
  const piManual = await isPiManualDepositEnabled();
  const binanceEnv = usdtBinance ? binanceWalletEnvironment() : null;

  let binanceSpotOk: boolean | null = null;
  let binanceEnableWithdrawals: boolean | null = null;
  let binanceEnableReading: boolean | null = null;
  let binanceIpRestrict: boolean | null = null;

  if (usdtBinance && usdtProvider === "binance") {
    binanceSpotOk = await probePlatformBinanceSpot();
    const restrictions = await fetchPlatformBinanceApiRestrictions();
    if (restrictions) {
      binanceEnableWithdrawals = restrictions.enableWithdrawals;
      binanceEnableReading = restrictions.enableReading;
      binanceIpRestrict = restrictions.ipRestrict;
    }
  }

  const usdtBinanceNeedsSetup =
    usdtProvider === "binance" &&
    usdtBinance &&
    (binanceSpotOk === false ||
      binanceEnableWithdrawals === false ||
      binanceEnableReading === false);

  return {
    usdtEnabled,
    usdtProvider,
    usdtNetworks,
    usdtBinance,
    usdtOkx,
    piManual,
    binanceEnv,
    binancePortal: binanceEnv ? binanceWalletPortalLabel(binanceEnv) : null,
    binanceApiBase: usdtBinance ? binanceWalletApiBase() : null,
    binanceSpotOk,
    binanceEnableWithdrawals,
    binanceEnableReading,
    binanceIpRestrict,
    usdtBinanceNeedsSetup,
  };
}
