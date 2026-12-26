import { ensureUserMcbUtilityCutover } from "@/lib/mcb-bp-migration-service";
import { isMcbUtilityLedgerEnabled } from "@/lib/mcb-utility-config";
import { tryGrantMcbUtility } from "@/lib/mcb-utility-service";
import { REWARD_GRANT } from "@/lib/reward-points-config";

const STARTER_IDEMPOTENCY = "community_testnet_starter_1000_v1";

/** McB ledger cutover + one-time 1000 McB playground credit (on top of existing balance). */
export async function ensureMcBCommunityBootstrap(userId: string): Promise<void> {
  if (!isMcbUtilityLedgerEnabled()) return;
  await ensureUserMcbUtilityCutover(userId);
  await tryGrantMcbUtility({
    userId,
    grantType: REWARD_GRANT.COMMUNITY_TESTNET_STARTER,
    idempotencyKey: STARTER_IDEMPOTENCY,
    skipMonthlyCap: true,
  });
}