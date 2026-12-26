import { ensureUserMcbUtilityCutover } from "@/lib/mcb-bp-migration-service";
import {
  isMcbUtilityLedgerEnabled,
  LEGACY_BP_PER_MCB,
} from "@/lib/mcb-utility-config";
import { tryGrantMcbUtility } from "@/lib/mcb-utility-service";
import { checkCommunityStarterAirdropBudget } from "@/lib/community/mcb-community-airdrop-budget";
import { REWARD_GRANT } from "@/lib/reward-points-config";

const STARTER_IDEMPOTENCY = "community_testnet_starter_1000_v1";

export type McBCommunityBootstrapResult =
  | { granted: true; amountMcb: number }
  | {
      granted: false;
      reason:
        | "ledger_off"
        | "starter_disabled"
        | "starter_pool_exhausted"
        | "in_app_supply_ceiling"
        | "already";
    };

/**
 * McB ledger cutover + one-shot starter McB if the limited airdrop pool allows it.
 * Idempotent per user; global pool tracked in mcb_utility_grants.
 */
export async function ensureMcBCommunityBootstrap(
  userId: string,
): Promise<McBCommunityBootstrapResult> {
  if (!isMcbUtilityLedgerEnabled()) {
    return { granted: false, reason: "ledger_off" };
  }
  await ensureUserMcbUtilityCutover(userId);

  const budget = await checkCommunityStarterAirdropBudget();
  if (!budget.ok) {
    return { granted: false, reason: budget.code };
  }

  const bpPoints = Math.floor(budget.perUserMcb * LEGACY_BP_PER_MCB);
  const mcb = await tryGrantMcbUtility({
    userId,
    grantType: REWARD_GRANT.COMMUNITY_TESTNET_STARTER,
    idempotencyKey: STARTER_IDEMPOTENCY,
    bpPoints,
    skipMonthlyCap: true,
    meta: {
      airdropPool: "community_testnet_starter",
      perUserMcb: budget.perUserMcb,
      poolRemainingBefore: budget.poolRemainingMcb,
    },
  });

  if (!mcb.granted) {
    return { granted: false, reason: "already" };
  }
  return { granted: true, amountMcb: mcb.amountMcb };
}