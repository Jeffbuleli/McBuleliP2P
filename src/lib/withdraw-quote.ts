import {
  binanceUsdtNetworkWithdrawConfig,
  resolveBinanceWithdrawIsInternal,
  normalizeWithdrawAddressForNetwork,
} from "@/lib/binance";
import { okxUsdtNetworkWithdrawConfig } from "@/lib/okx";
import type { NetworkId } from "@/lib/networks";
import {
  isUsdtNetworkAllowed,
  resolveUsdtWalletProvider,
} from "@/lib/usdt-wallet-provider";
import {
  DEFAULT_BINANCE_WITHDRAW_INTERNAL_MIN_USDT,
  DEFAULT_BINANCE_WITHDRAW_MIN_USDT,
  EXTERNAL_WITHDRAW_FEE_USDT,
  MCBULELI_MIN_WITHDRAW_NET_EXTERNAL_USDT,
  MCBULELI_MIN_WITHDRAW_NET_INTERNAL_USDT,
} from "@/lib/withdraw-fees";

export type UsdtWithdrawQuote = {
  provider: "binance" | "okx" | "manual";
  isInternal: boolean;
  userFeeUsdt: number;
  minNetUsdt: number;
  /** Network list fee from active CEX (field name kept for API compat). */
  binanceListFeeUsdt: number;
  binanceWithdrawMin: number;
  binanceWithdrawInternalMin: number;
};

/** Quote user fee + minimum net from active USDT CEX config. */
export async function resolveUsdtWithdrawQuote(args: {
  network: NetworkId;
  address: string;
}): Promise<UsdtWithdrawQuote> {
  const provider = resolveUsdtWalletProvider();

  if (provider === "okx") {
    if (!isUsdtNetworkAllowed("okx", args.network)) {
      throw new Error("withdraw_network_unsupported_provider");
    }
    let withdrawFee = 0;
    let withdrawMin = DEFAULT_BINANCE_WITHDRAW_MIN_USDT;
    try {
      const cfg = await okxUsdtNetworkWithdrawConfig(args.network);
      withdrawFee = cfg.withdrawFee;
      withdrawMin = cfg.withdrawMin || DEFAULT_BINANCE_WITHDRAW_MIN_USDT;
    } catch {
      /* defaults */
    }
    return {
      provider: "okx",
      isInternal: false,
      userFeeUsdt: EXTERNAL_WITHDRAW_FEE_USDT,
      minNetUsdt: MCBULELI_MIN_WITHDRAW_NET_EXTERNAL_USDT,
      binanceListFeeUsdt: withdrawFee,
      binanceWithdrawMin: withdrawMin,
      binanceWithdrawInternalMin: DEFAULT_BINANCE_WITHDRAW_INTERNAL_MIN_USDT,
    };
  }

  let config = {
    withdrawFee: 0,
    withdrawMin: DEFAULT_BINANCE_WITHDRAW_MIN_USDT,
    withdrawInternalMin: DEFAULT_BINANCE_WITHDRAW_INTERNAL_MIN_USDT,
    withdrawTag: false,
  };
  if (provider === "binance") {
    try {
      config = await binanceUsdtNetworkWithdrawConfig(args.network);
    } catch {
      /* fall back to defaults */
    }
  }

  const normalized = normalizeWithdrawAddressForNetwork(
    args.network,
    args.address,
  );
  const isInternal =
    provider === "binance" && normalized.length >= 10
      ? await resolveBinanceWithdrawIsInternal({
          network: args.network,
          address: args.address,
        })
      : false;

  const userFeeUsdt = EXTERNAL_WITHDRAW_FEE_USDT;
  const minNetUsdt = isInternal
    ? MCBULELI_MIN_WITHDRAW_NET_INTERNAL_USDT
    : MCBULELI_MIN_WITHDRAW_NET_EXTERNAL_USDT;

  return {
    provider: provider ?? "manual",
    isInternal,
    userFeeUsdt,
    minNetUsdt,
    binanceListFeeUsdt: config.withdrawFee,
    binanceWithdrawMin: config.withdrawMin,
    binanceWithdrawInternalMin: config.withdrawInternalMin,
  };
}
