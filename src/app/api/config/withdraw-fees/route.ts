import { NextResponse } from "next/server";
import {
  EXTERNAL_WITHDRAW_FEE_PI,
  EXTERNAL_WITHDRAW_FEE_USDT,
  MCBULELI_MIN_WITHDRAW_NET_EXTERNAL_USDT,
  MIN_WITHDRAW_NET_PI,
} from "@/lib/withdraw-fees";
import { resolveBinanceUsdtWithdrawFee } from "@/lib/withdraw-fee-split";
import { binanceUsdtNetworkWithdrawConfig } from "@/lib/binance";
import { okxUsdtNetworkWithdrawConfig } from "@/lib/okx";
import type { NetworkId } from "@/lib/networks";
import { getBinanceWalletCredentials, hasOkxKeys } from "@/lib/env";
import {
  resolveUsdtWalletProvider,
  usdtNetworksForProvider,
} from "@/lib/usdt-wallet-provider";
import {
  depositValidationSlaHours,
  withdrawalSlaHours,
} from "@/lib/manual-ops-sla";
import { platformMcbServiceFeeAmount } from "@/lib/platform-mcb-service-fee";

/** Fixed platform fee + minimum net withdrawal (no secrets). */
export async function GET() {
  const binanceFeeByNetwork: Partial<Record<NetworkId, number>> = {};
  const binanceMinByNetwork: Partial<Record<NetworkId, number>> = {};
  const provider = resolveUsdtWalletProvider();
  const networks = provider
    ? usdtNetworksForProvider(provider)
    : (["TRC20", "ERC20", "BEP20"] as NetworkId[]);

  if (provider === "okx" && hasOkxKeys()) {
    for (const net of networks) {
      try {
        const cfg = await okxUsdtNetworkWithdrawConfig(net);
        binanceFeeByNetwork[net] = cfg.withdrawFee;
        binanceMinByNetwork[net] = cfg.withdrawMin;
      } catch {
        /* skip */
      }
    }
  } else {
    try {
      getBinanceWalletCredentials();
      for (const net of networks) {
        const cfg = await binanceUsdtNetworkWithdrawConfig(net);
        binanceFeeByNetwork[net] = cfg.withdrawFee;
        binanceMinByNetwork[net] = cfg.withdrawMin;
      }
    } catch {
      for (const net of networks) {
        const fee = await resolveBinanceUsdtWithdrawFee(net);
        if (fee != null) binanceFeeByNetwork[net] = fee;
      }
    }
  }

  return NextResponse.json({
    feeUsdt: EXTERNAL_WITHDRAW_FEE_USDT,
    minNetUsdt: MCBULELI_MIN_WITHDRAW_NET_EXTERNAL_USDT,
    feePi: EXTERNAL_WITHDRAW_FEE_PI,
    minNetPi: MIN_WITHDRAW_NET_PI,
    usdtProvider: provider,
    usdtNetworks: networks,
    binanceFeeByNetwork,
    binanceMinByNetwork,
    withdrawalSlaHours: withdrawalSlaHours(),
    depositValidationSlaHours: depositValidationSlaHours(),
    platformMcbServiceFee: platformMcbServiceFeeAmount(),
  });
}
