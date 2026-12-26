import { NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/session";
import {
  REWARD_GRANT,
  REWARD_POINTS,
  REWARD_SPEND,
} from "@/lib/reward-points-config";
import { rewardBpPointsToMcbAmount } from "@/lib/mcb-utility-config";
import { PI_MCB_TESTNET_ISSUER_G } from "@/lib/pi-mcb-public";
import {
  getMcbDepositPublicConfig,
  getMcbUtilityPendingWithdrawal,
  getMcbUtilitySummary,
  getMcbWithdrawPublicConfig,
  listMcbUtilityLedger,
} from "@/lib/mcb-utility-service";
import { ensureMcBCommunityBootstrap } from "@/lib/community/mcb-community-bootstrap";
import {
  getRewardPointsSummary,
  listActiveRewardPerks,
  listRewardPointLedger,
  reconcileUserRewardPoints,
} from "@/lib/reward-points-service";

export const dynamic = "force-dynamic";

export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  try {
    await reconcileUserRewardPoints(userId);
    await ensureMcBCommunityBootstrap(userId);
  } catch (e) {
    console.error("[rewards/me] reconcile failed", e);
  }

  const [summary, activePerks, mcbSummary, withdrawConfig, depositConfig, pendingWithdraw] =
    await Promise.all([
      getRewardPointsSummary(userId),
      listActiveRewardPerks(userId),
      getMcbUtilitySummary(userId),
      Promise.resolve(getMcbWithdrawPublicConfig()),
      Promise.resolve(getMcbDepositPublicConfig()),
      getMcbUtilityPendingWithdrawal(userId),
    ]);

  const displayMcb = mcbSummary.ledgerEnabled;
  const ledger = displayMcb
    ? (await listMcbUtilityLedger(userId, 40)).map((r) => ({
        id: r.id,
        amount: r.amountMcb,
        grantType: r.grantType,
        note: r.note,
        createdAt: r.createdAt,
      }))
    : await listRewardPointLedger(userId, 40);

  return NextResponse.json({
    displayMode: displayMcb ? "mcb" : "bp",
    balance: displayMcb ? mcbSummary.balance : summary.balance,
    monthlyEarned: displayMcb ? mcbSummary.monthlyEarned : summary.monthlyEarned,
    monthlyCap: displayMcb ? mcbSummary.monthlyCap : summary.monthlyCap,
    piWalletTestnetG: mcbSummary.piWalletTestnetG,
    piTestnetIssuer: PI_MCB_TESTNET_ISSUER_G,
    earnRates: Object.fromEntries(
      Object.entries({
      [REWARD_GRANT.EMAIL_VERIFIED]: REWARD_POINTS[REWARD_GRANT.EMAIL_VERIFIED],
      [REWARD_GRANT.KYC_APPROVED]: REWARD_POINTS[REWARD_GRANT.KYC_APPROVED],
      [REWARD_GRANT.BOT_FIRST_SUBSCRIPTION]:
        REWARD_POINTS[REWARD_GRANT.BOT_FIRST_SUBSCRIPTION],
      [REWARD_GRANT.STAKING_OPENED]: REWARD_POINTS[REWARD_GRANT.STAKING_OPENED],
      [REWARD_GRANT.STAKING_MATURED]: REWARD_POINTS[REWARD_GRANT.STAKING_MATURED],
      [REWARD_GRANT.P2P_TRADE_COMPLETED]:
        REWARD_POINTS[REWARD_GRANT.P2P_TRADE_COMPLETED],
      [REWARD_GRANT.TRAINING_ENROLLED]:
        REWARD_POINTS[REWARD_GRANT.TRAINING_ENROLLED],
      [REWARD_GRANT.TRAINING_SESSION_ATTENDED]:
        REWARD_POINTS[REWARD_GRANT.TRAINING_SESSION_ATTENDED],
      [REWARD_GRANT.TRAINING_QUIZ_PASSED]:
        REWARD_POINTS[REWARD_GRANT.TRAINING_QUIZ_PASSED],
      [REWARD_GRANT.COMMUNITY_PROFILE_SETUP]:
        REWARD_POINTS[REWARD_GRANT.COMMUNITY_PROFILE_SETUP],
      [REWARD_GRANT.COMMUNITY_FIRST_POST]:
        REWARD_POINTS[REWARD_GRANT.COMMUNITY_FIRST_POST],
      [REWARD_GRANT.COMMUNITY_POST_TEXT]:
        REWARD_POINTS[REWARD_GRANT.COMMUNITY_POST_TEXT],
      [REWARD_GRANT.COMMUNITY_POST_IMAGE]:
        REWARD_POINTS[REWARD_GRANT.COMMUNITY_POST_IMAGE],
      [REWARD_GRANT.COMMUNITY_POST_VIDEO]:
        REWARD_POINTS[REWARD_GRANT.COMMUNITY_POST_VIDEO],
      [REWARD_GRANT.COMMUNITY_COMMENT]:
        REWARD_POINTS[REWARD_GRANT.COMMUNITY_COMMENT],
      [REWARD_GRANT.COMMUNITY_LIKE]:
        REWARD_POINTS[REWARD_GRANT.COMMUNITY_LIKE],
      [REWARD_GRANT.COMMUNITY_BLOG_PUBLISH]:
        REWARD_POINTS[REWARD_GRANT.COMMUNITY_BLOG_PUBLISH],
      [REWARD_GRANT.COMMUNITY_QUESTION]:
        REWARD_POINTS[REWARD_GRANT.COMMUNITY_QUESTION],
      [REWARD_GRANT.COMMUNITY_ANSWER]:
        REWARD_POINTS[REWARD_GRANT.COMMUNITY_ANSWER],
      [REWARD_GRANT.COMMUNITY_LIVE_JOIN]:
        REWARD_POINTS[REWARD_GRANT.COMMUNITY_LIVE_JOIN],
    }).map(([k, v]) => [
      k,
      displayMcb ? rewardBpPointsToMcbAmount(v) : v,
    ]),
    ) as Record<string, number>,
    spendOptions: Object.entries(REWARD_SPEND)
      .filter(([id]) => id !== "COMMUNITY_POST_BOOST_24H")
      .map(([id, opt]) => ({
        id,
        perkType: opt.perkType,
        costBp: opt.costBp,
        cost: displayMcb ? rewardBpPointsToMcbAmount(opt.costBp) : opt.costBp,
        discountPercent: opt.discountPercent,
        validDays: opt.validDays,
      })),
    activePerks,
    grants: summary.grants,
    ledger,
    withdraw: displayMcb
      ? { config: withdrawConfig, pending: pendingWithdraw }
      : undefined,
    deposit: displayMcb ? { config: depositConfig } : undefined,
  });
}
