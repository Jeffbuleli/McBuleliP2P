import crypto from "node:crypto";
import type { NetworkId } from "@/lib/networks";
import { okxChainForUsdtNetwork } from "@/lib/networks";

const DEFAULT_BASE = "https://www.okx.com";

function baseUrl() {
  return (process.env.OKX_API_BASE ?? DEFAULT_BASE).replace(/\/$/, "");
}

function credentials() {
  const key = process.env.OKX_API_KEY?.trim();
  const secret = process.env.OKX_API_SECRET?.trim();
  const passphrase = process.env.OKX_API_PASSPHRASE?.trim();
  if (!key || !secret || !passphrase) {
    throw new Error("OKX API credentials are not configured");
  }
  return { key, secret, passphrase };
}

function sign(secret: string, ts: string, method: string, path: string, body: string) {
  const prehash = ts + method.toUpperCase() + path + body;
  return crypto.createHmac("sha256", secret).update(prehash).digest("base64");
}

type OkxEnvelope<T> = {
  code: string;
  msg: string;
  data: T;
};

async function okxPrivateJson<T>(method: "GET" | "POST", pathWithQuery: string, body = ""): Promise<T> {
  const { key, secret, passphrase } = credentials();
  const ts = new Date().toISOString();
  const sig = sign(secret, ts, method, pathWithQuery, body);
  const url = `${baseUrl()}${pathWithQuery}`;
  const res = await fetch(url, {
    method,
    headers: {
      "OK-ACCESS-KEY": key,
      "OK-ACCESS-SIGN": sig,
      "OK-ACCESS-TIMESTAMP": ts,
      "OK-ACCESS-PASSPHRASE": passphrase,
      "Content-Type": "application/json",
    },
    body: method === "POST" ? body : undefined,
    cache: "no-store",
  });
  const json = (await res.json()) as OkxEnvelope<T>;
  if (!res.ok || json.code !== "0") {
    throw new Error(
      `OKX ${pathWithQuery}: ${json.msg ?? res.statusText} (code ${json.code})`,
    );
  }
  return json.data;
}

export async function okxDepositAddress(args: { ccy: string; chain: string }) {
  const q = new URLSearchParams({
    ccy: args.ccy,
    chain: args.chain,
  });
  const path = `/api/v5/asset/deposit-address?${q}`;
  const rows = await okxPrivateJson<
    { addr: string; tag?: string; selected?: string }[]
  >("GET", path);
  const row = rows[0];
  if (!row?.addr) {
    throw new Error("OKX returned no deposit address");
  }
  return {
    address: row.addr.trim(),
    tag: row.tag?.trim() ? row.tag.trim() : null,
  };
}

export async function okxUsdtDepositAddress(network: NetworkId) {
  const chain = okxChainForUsdtNetwork(network);
  return okxDepositAddress({ ccy: "USDT", chain });
}

export type OkxDepositHistoryRow = {
  txId?: string;
  to?: string;
  ccy?: string;
  chain?: string;
  /** 0 pending, 1 credited, 2 success (varies by OKX docs) */
  state?: string;
  actualDepAmt?: string;
  amt?: string;
};

export async function okxDepositHistoryByTxid(args: { ccy: string; txId: string }) {
  const q = new URLSearchParams({
    ccy: args.ccy,
    txId: args.txId,
  });
  const path = `/api/v5/asset/deposit-history?${q}`;
  const rows = await okxPrivateJson<OkxDepositHistoryRow[]>("GET", path);
  return Array.isArray(rows) ? rows : [];
}

/** Recent funding deposits (scanner). OKX `after`/`before` are pagination cursors (ms). */
export async function okxRecentDepositHistory(args: {
  ccy: string;
  limit?: number;
}): Promise<OkxDepositHistoryRow[]> {
  const q = new URLSearchParams({
    ccy: args.ccy,
    limit: String(Math.min(Math.max(args.limit ?? 100, 1), 100)),
  });
  const path = `/api/v5/asset/deposit-history?${q}`;
  const rows = await okxPrivateJson<OkxDepositHistoryRow[]>("GET", path);
  return Array.isArray(rows) ? rows : [];
}

export function okxDepositAmount(row: OkxDepositHistoryRow): number {
  const raw = row.actualDepAmt ?? row.amt ?? "";
  const n = Number(raw);
  return Number.isFinite(n) ? n : NaN;
}

export function okxDepositStateIsFinal(state: string | undefined): boolean {
  const s = (state ?? "").trim();
  return s === "1" || s === "2";
}

export type OkxCurrencyChain = {
  ccy: string;
  chain: string;
  fee?: string;
  minFee?: string;
  maxFee?: string;
  minWd?: string;
  canWd?: boolean | string;
  canDep?: boolean | string;
};

export async function okxUsdtNetworkWithdrawConfig(network: NetworkId): Promise<{
  withdrawFee: number;
  withdrawMin: number;
  chain: string;
}> {
  const chain = okxChainForUsdtNetwork(network);
  const q = new URLSearchParams({ ccy: "USDT" });
  const rows = await okxPrivateJson<OkxCurrencyChain[]>(
    "GET",
    `/api/v5/asset/currencies?${q}`,
  );
  const row = (Array.isArray(rows) ? rows : []).find(
    (r) => (r.chain ?? "").toUpperCase() === chain.toUpperCase(),
  );
  if (!row) {
    throw new Error(`okx_currency_chain_not_found:${chain}`);
  }
  const fee = Number(row.minFee ?? row.fee ?? "0");
  const minWd = Number(row.minWd ?? "0");
  return {
    chain,
    withdrawFee: Number.isFinite(fee) ? fee : 0,
    withdrawMin: Number.isFinite(minWd) ? minWd : 0,
  };
}

export async function okxUsdtWithdrawFee(network: NetworkId): Promise<number> {
  const cfg = await okxUsdtNetworkWithdrawConfig(network);
  return cfg.withdrawFee;
}

/**
 * OKX on-chain withdraw: `amt` is credited to the destination; `fee` is charged on top.
 * We send net as amt so the user receives the declared net.
 */
export async function okxWithdrawUsdt(args: {
  network: NetworkId;
  address: string;
  netAmount: string;
  tag?: string;
  clientId?: string;
}): Promise<{ id: string }> {
  const net = Number(args.netAmount);
  if (!Number.isFinite(net) || net <= 0) {
    throw new Error("invalid_withdraw_amount");
  }
  const cfg = await okxUsdtNetworkWithdrawConfig(args.network);
  const amt = net.toFixed(8).replace(/\.?0+$/, "") || "0";
  const fee = cfg.withdrawFee.toFixed(8).replace(/\.?0+$/, "") || "0";
  const body: Record<string, string> = {
    ccy: "USDT",
    amt,
    dest: "4",
    toAddr: args.address.trim(),
    chain: cfg.chain,
    fee,
  };
  if (args.clientId?.trim()) {
    body.clientId = args.clientId.trim().slice(0, 32);
  }
  const rows = await okxPrivateJson<{ wdId?: string; clientId?: string }[]>(
    "POST",
    "/api/v5/asset/withdrawal",
    JSON.stringify(body),
  );
  const id = rows?.[0]?.wdId?.trim();
  if (!id) throw new Error("OKX withdrawal returned no wdId");
  return { id };
}

export type OkxWithdrawHistoryRow = {
  wdId?: string;
  clientId?: string;
  txId?: string;
  ccy?: string;
  chain?: string;
  amt?: string;
  fee?: string;
  state?: string;
};

export async function okxWithdrawHistoryById(
  wdId: string,
): Promise<OkxWithdrawHistoryRow | null> {
  const q = new URLSearchParams({ wdId: wdId.trim() });
  const rows = await okxPrivateJson<OkxWithdrawHistoryRow[]>(
    "GET",
    `/api/v5/asset/withdrawal-history?${q}`,
  );
  return Array.isArray(rows) && rows[0] ? rows[0] : null;
}

/** Public (unsigned) last trade price, e.g. PI-USDT. */
export async function okxPublicTickerLast(instId: string): Promise<string | null> {
  const q = new URLSearchParams({ instId });
  const url = `${baseUrl()}/api/v5/market/ticker?${q}`;
  const res = await fetch(url, { cache: "no-store" });
  const json = (await res.json()) as OkxEnvelope<{ last: string }[]>;
  if (!res.ok || json.code !== "0" || !json.data?.[0]) {
    return null;
  }
  return json.data[0].last ?? null;
}
