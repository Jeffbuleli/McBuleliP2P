/**
 * McB utility balance (Pi ecosystem) — replaces BP for earn/spend in-app.
 * Migration from BP uses LEGACY_BP_PER_MCB (same as former claim ratio).
 */

/** Former BP → McB claim ratio; fixed for one-shot migration only. */
export const LEGACY_BP_PER_MCB = 100;

/** Max McB earned per user per UTC month (was REWARD_MONTHLY_EARN_CAP = 4000 BP). */
export const REWARD_MONTHLY_EARN_CAP_MCB = 40;

/** Stellar / Pi asset amount precision. */
export const MCB_UTILITY_DECIMALS = 7;

const MCB_SCALE = 10 ** MCB_UTILITY_DECIMALS;

/**
 * Convert legacy BP to McB utility amount (floor — never over-credit).
 */
export function bpToMcbUtilityAmount(bp: number): number {
  if (!Number.isFinite(bp) || bp <= 0) return 0;
  const floored = Math.floor((bp * MCB_SCALE) / LEGACY_BP_PER_MCB);
  return floored / MCB_SCALE;
}

export function formatMcbUtilityAmount(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return "0";
  return n.toFixed(MCB_UTILITY_DECIMALS).replace(/\.?0+$/, "");
}

/** Convert earn grant size from legacy BP integer to McB amount. */
export function rewardBpPointsToMcbAmount(bpPoints: number): number {
  return bpToMcbUtilityAmount(bpPoints);
}

/** Convert sink cost from BP to McB (same ratio). */
export function spendBpCostToMcbAmount(costBp: number): number {
  return bpToMcbUtilityAmount(costBp);
}

export function isMcbUtilityLedgerEnabled(): boolean {
  return process.env.MCB_UTILITY_LEDGER_ENABLED === "true";
}

/** On-chain McB issuer/network for in-app sync (scripts + workers). Default testnet. */
export function getMcbUtilityChainNetwork(): "testnet" | "mainnet" {
  const n = (process.env.PI_MCB_NETWORK ?? "testnet").trim().toLowerCase();
  return n === "mainnet" ? "mainnet" : "testnet";
}

/**
 * Earn, starter, activity grants in-app — **testnet only** unless governance explicitly
 * enables mainnet (discouraged). See docs/mcb-utility-economy-policy.md
 */
export function isMcbUtilityInAppGrantsEnabled(): boolean {
  if (!isMcbUtilityLedgerEnabled()) return false;
  if (process.env.MCB_UTILITY_IN_APP_GRANTS_MAINNET_ENABLED === "true") return true;
  return getMcbUtilityChainNetwork() === "testnet";
}

export function isMcbUtilityWithdrawEnabled(): boolean {
  if (process.env.MCB_UTILITY_WITHDRAW_ENABLED !== "true") return false;
  if (process.env.MCB_UTILITY_WITHDRAW_MAINNET_ENABLED === "true") return true;
  return getMcbUtilityChainNetwork() === "testnet";
}

export function hasMcbPiDistributorSecret(): boolean {
  const shared = process.env.PI_MCB_DISTRIBUTOR_SECRET?.trim();
  const test = process.env.PI_MCB_DISTRIBUTOR_SECRET_TESTNET?.trim();
  return Boolean(shared || test);
}

/** VPS cron: sign Stellar payouts (testnet distributor secret in env). */
export function isMcbUtilityWithdrawAutoEnabled(): boolean {
  if (!isMcbUtilityWithdrawEnabled() || !isMcbUtilityLedgerEnabled()) {
    return false;
  }
  if (process.env.MCB_UTILITY_WITHDRAW_AUTO_ENABLED !== "true") {
    return false;
  }
  return hasMcbPiDistributorSecret();
}

export function isMcbUtilityDepositEnabled(): boolean {
  if (process.env.MCB_UTILITY_DEPOSIT_ENABLED !== "true" || !isMcbUtilityLedgerEnabled()) {
    return false;
  }
  if (process.env.MCB_UTILITY_DEPOSIT_MAINNET_ENABLED === "true") return true;
  return getMcbUtilityChainNetwork() === "testnet";
}

export function isMcbUtilityDepositAutoEnabled(): boolean {
  if (!isMcbUtilityDepositEnabled()) return false;
  return String(process.env.MCB_UTILITY_DEPOSIT_AUTO_ENABLED ?? "1").trim() !== "0";
}

export function getMcbUtilityDepositMin(): number {
  return envPositiveNumber("MCB_UTILITY_DEPOSIT_MIN", 1);
}

/** Legacy helper — on-chain Pi deposits are not capped per day (see creditMcbUtilityFromStellarDeposit). */
export function getMcbUtilityDepositMaxPerDay(): number | null {
  const raw = process.env.MCB_UTILITY_DEPOSIT_MAX_PER_DAY?.trim();
  if (raw === "0" || raw?.toLowerCase() === "none") return null;
  if (!raw) return null;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** Treasury G… that receives inbound McB (defaults to distributor public). */
export function getMcbPiDepositPublicG(): string {
  const explicit =
    process.env.PI_MCB_DEPOSIT_G?.trim() ||
    process.env.PI_MCB_DISTRIBUTOR_PUBLIC_G?.trim();
  return explicit ?? "";
}

function envPositiveNumber(key: string, fallback: number): number {
  const raw = process.env[key]?.trim();
  if (!raw) return fallback;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export function getMcbUtilityWithdrawMin(): number {
  return envPositiveNumber("MCB_UTILITY_WITHDRAW_MIN", 1);
}

export function getMcbUtilityWithdrawMaxPerTx(): number {
  return envPositiveNumber("MCB_UTILITY_WITHDRAW_MAX_PER_TX", 100);
}

export function getMcbUtilityWithdrawMaxPerDay(): number {
  return envPositiveNumber("MCB_UTILITY_WITHDRAW_MAX_PER_DAY", 1000);
}

/** Parse user-facing McB amount (up to 7 decimals). */
export function parseMcbUtilityAmount(input: unknown): number | null {
  if (typeof input === "number") {
    if (!Number.isFinite(input) || input <= 0) return null;
    const scaled = Math.round(input * MCB_SCALE);
    return scaled / MCB_SCALE;
  }
  if (typeof input === "string") {
    const t = input.trim();
    if (!/^\d+(\.\d{1,7})?$/.test(t)) return null;
    const n = Number(t);
    if (!Number.isFinite(n) || n <= 0) return null;
    return n;
  }
  return null;
}

const STELLAR_G = /^G[A-Z2-7]{55}$/;

export function isValidPiWalletPublicKey(g: string): boolean {
  return STELLAR_G.test(g.trim());
}

export function getMcbBpMigrationMaxTotalMcb(): number | null {
  const raw = process.env.MCB_BP_MIGRATION_MAX_TOTAL_MCB?.trim();
  if (!raw) return null;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** One-shot community / testnet playground grant per user (McB). 0 = disabled — see docs/mcb-utility-economy-policy.md */
export function getCommunityStarterPerUserMcb(): number {
  return envPositiveNumber("MCB_COMMUNITY_STARTER_PER_USER_MCB", 0);
}

/**
 * Global cap on McB minted via COMMUNITY_TESTNET_STARTER (limited airdrop pool).
 * `0` or unset with explicit "none" — see getter: default 500_000 on testnet ops.
 */
export function getCommunityStarterAirdropCapMcb(): number | null {
  const raw = process.env.MCB_COMMUNITY_STARTER_AIRDROP_CAP_MCB?.trim();
  if (raw === "0" || raw?.toLowerCase() === "none") return null;
  if (!raw) return 500_000;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : 500_000;
}

/**
 * Optional ceiling on total in-app McB balances (grants + deposits − outflows).
 * Blocks new starter grants when circulation + per-user would exceed ceiling.
 */
export function getMcbUtilityInAppSupplyCeilingMcb(): number | null {
  const raw = process.env.MCB_UTILITY_IN_APP_SUPPLY_CEILING_MCB?.trim();
  if (!raw || raw === "0" || raw.toLowerCase() === "none") return null;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : null;
}
