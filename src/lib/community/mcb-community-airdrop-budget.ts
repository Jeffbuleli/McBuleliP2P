import { eq, sql } from "drizzle-orm";
import { getDb, mcbUtilityGrants, users } from "@/db";
import {
  getCommunityStarterAirdropCapMcb,
  getCommunityStarterPerUserMcb,
  getMcbUtilityInAppSupplyCeilingMcb,
} from "@/lib/mcb-utility-config";
import { REWARD_GRANT } from "@/lib/reward-points-config";

export type StarterAirdropBudgetCheck =
  | { ok: true; perUserMcb: number; poolRemainingMcb: number }
  | { ok: false; code: "starter_disabled" | "starter_pool_exhausted" | "in_app_supply_ceiling" };

/** McB already issued via the one-shot community starter grant (all users). */
export async function totalCommunityStarterAirdropMcb(): Promise<number> {
  const db = getDb();
  const [row] = await db
    .select({
      total: sql<string>`coalesce(sum(${mcbUtilityGrants.amountMcb}::numeric), 0)`,
    })
    .from(mcbUtilityGrants)
    .where(eq(mcbUtilityGrants.grantType, REWARD_GRANT.COMMUNITY_TESTNET_STARTER));
  const n = Number(row?.total ?? 0);
  return Number.isFinite(n) ? n : 0;
}

/** Sum of in-app utility balances (deposits + grants − spends). */
export async function totalMcbUtilityInAppCirculation(): Promise<number> {
  const db = getDb();
  const [row] = await db
    .select({
      total: sql<string>`coalesce(sum(${users.mcbUtilityBalance}::numeric), 0)`,
    })
    .from(users);
  const n = Number(row?.total ?? 0);
  return Number.isFinite(n) ? n : 0;
}

/**
 * Whether a new per-user starter grant fits the limited testnet airdrop pool.
 * See docs/mcb-testnet-airdrop-policy.md (mainnet template).
 */
export async function checkCommunityStarterAirdropBudget(): Promise<StarterAirdropBudgetCheck> {
  const perUserMcb = getCommunityStarterPerUserMcb();
  if (perUserMcb <= 0) {
    return { ok: false, code: "starter_disabled" };
  }

  const poolCap = getCommunityStarterAirdropCapMcb();
  if (poolCap != null) {
    const issued = await totalCommunityStarterAirdropMcb();
    const remaining = poolCap - issued;
    if (remaining + 1e-9 < perUserMcb) {
      return { ok: false, code: "starter_pool_exhausted" };
    }
  }

  const supplyCeiling = getMcbUtilityInAppSupplyCeilingMcb();
  if (supplyCeiling != null) {
    const circulation = await totalMcbUtilityInAppCirculation();
    if (circulation + perUserMcb > supplyCeiling + 1e-9) {
      return { ok: false, code: "in_app_supply_ceiling" };
    }
  }

  const issued = await totalCommunityStarterAirdropMcb();
  const poolCapVal = poolCap ?? Number.POSITIVE_INFINITY;
  const poolRemaining = Math.max(0, poolCapVal - issued);

  return { ok: true, perUserMcb, poolRemainingMcb: poolRemaining };
}