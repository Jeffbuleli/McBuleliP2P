export type NetworkId = "TRC20" | "ERC20" | "BEP20";

/** Deposit provider - Binance (USDT) or OKX (Pi Network). */
export type CexId = "binance" | "okx";

export type NetworkSpec = {
  id: NetworkId;
  label: string;
  /** Binance `network` parameter for USDT deposits / withdrawals */
  binanceNetwork: string;
  /**
   * Default OKX `chain` for USDT (override via OKX_USDT_TRC20_CHAIN / OKX_USDT_ERC20_CHAIN).
   * BEP20 is not supported on OKX funding rails.
   */
  okxChain: string | null;
  /** UI accent */
  badgeClass: string;
  /** Approximate confirmations shown to user */
  defaultConfirmations: number;
};

export const USDT_NETWORKS: Record<NetworkId, NetworkSpec> = {
  TRC20: {
    id: "TRC20",
    label: "TRC20 (Tron)",
    binanceNetwork: "TRX",
    okxChain: "USDT-TRC20",
    badgeClass: "bg-emerald-600 text-white",
    defaultConfirmations: 19,
  },
  ERC20: {
    id: "ERC20",
    label: "ERC20 (Ethereum)",
    binanceNetwork: "ETH",
    okxChain: "USDT-ERC20",
    badgeClass: "bg-sky-600 text-white",
    defaultConfirmations: 12,
  },
  BEP20: {
    id: "BEP20",
    label: "BEP20 (BSC)",
    binanceNetwork: "BSC",
    okxChain: null,
    badgeClass: "bg-amber-400 text-stone-900",
    defaultConfirmations: 15,
  },
};

export const ASSETS = ["USDT", "PI"] as const;
export type AssetId = (typeof ASSETS)[number];

export function parseNetwork(id: string): NetworkId | null {
  if (id === "TRC20" || id === "ERC20" || id === "BEP20") return id;
  return null;
}

export function normalizeTxid(txid: string): string {
  return txid.trim();
}

/** Map CEX-reported network names to our canonical network for comparison */
export function canonicalFromBinanceNetwork(
  coin: string,
  reported: string | undefined,
): NetworkId | null {
  const n = (reported ?? "").toUpperCase();
  if (coin.toUpperCase() !== "USDT") return null;
  if (n === "TRX" || n === "TRC20") return "TRC20";
  if (n === "ETH" || n === "ERC20") return "ERC20";
  if (n === "BSC" || n === "BEP20" || n === "BNB") return "BEP20";
  return null;
}

/** Map OKX `chain` (e.g. USDT-TRC20) to canonical network. */
export function canonicalFromOkxChain(
  ccy: string,
  chain: string | undefined,
): NetworkId | null {
  if (ccy.toUpperCase() !== "USDT") return null;
  const c = (chain ?? "").toUpperCase().replace(/_/g, "-");
  if (c.includes("TRC20") || c.endsWith("-TRX") || c === "TRX") return "TRC20";
  if (c.includes("ERC20") || c.endsWith("-ETH") || c === "ETH") return "ERC20";
  return null;
}

export function okxChainForUsdtNetwork(network: NetworkId): string {
  if (network === "TRC20") {
    return process.env.OKX_USDT_TRC20_CHAIN?.trim() || USDT_NETWORKS.TRC20.okxChain!;
  }
  if (network === "ERC20") {
    return process.env.OKX_USDT_ERC20_CHAIN?.trim() || USDT_NETWORKS.ERC20.okxChain!;
  }
  throw new Error(`okx_network_unsupported:${network}`);
}
