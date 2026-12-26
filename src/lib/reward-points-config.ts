/**
 * Buleli Points (BP) - off-chain utility rewards.
 */

export const REWARD_GRANT = {
  EMAIL_VERIFIED: "email_verified",
  KYC_APPROVED: "kyc_approved",
  BOT_FIRST_SUBSCRIPTION: "bot_first_subscription",
  STAKING_OPENED: "staking_opened",
  STAKING_MATURED: "staking_matured",
  P2P_TRADE_COMPLETED: "p2p_trade_completed",
  TRAINING_ENROLLED: "training_enrolled",
  TRAINING_SESSION_ATTENDED: "training_session_attended",
  TRAINING_QUIZ_PASSED: "training_quiz_passed",
  /** Community Hub - convertibles en McB (Phase 3 claim). */
  COMMUNITY_PROFILE_SETUP: "community_profile_setup",
  COMMUNITY_FIRST_POST: "community_first_post",
  COMMUNITY_POST_TEXT: "community_post_text",
  COMMUNITY_POST_IMAGE: "community_post_image",
  COMMUNITY_POST_VIDEO: "community_post_video",
  COMMUNITY_COMMENT: "community_comment",
  COMMUNITY_LIKE: "community_like",
  COMMUNITY_LIKE_RECEIVED: "community_like_received",
  COMMUNITY_SHARE: "community_share",
  COMMUNITY_BLOG_PUBLISH: "community_blog_publish",
  COMMUNITY_QUESTION: "community_question",
  COMMUNITY_ANSWER: "community_answer",
  COMMUNITY_ANSWER_ACCEPTED: "community_answer_accepted",
  COMMUNITY_ANSWER_UPVOTE: "community_answer_upvote",
  COMMUNITY_LIVE_JOIN: "community_live_join",
  COMMUNITY_SIGNAL_PUBLISH: "community_signal_publish",
  COMMUNITY_SIGNAL_WIN: "community_signal_win",
  COMMUNITY_TRADER_FOLLOW: "community_trader_follow",
  BOT_COPY_LEAD: "bot_copy_lead",
  COMMUNITY_STORY_TEXT: "community_story_text",
  COMMUNITY_STORY_IMAGE: "community_story_image",
  COMMUNITY_STORY_VIDEO: "community_story_video",
  COMMUNITY_STORY_VIEW: "community_story_view",
  COMMUNITY_STORY_VIEW_RECEIVED: "community_story_view_received",
  /** 100_000 BP-tier → 1000 McB one-shot testnet playground (see rewardBpPointsToMcbAmount). */
  COMMUNITY_TESTNET_STARTER: "community_testnet_starter",
} as const;

export type RewardGrantType =
  (typeof REWARD_GRANT)[keyof typeof REWARD_GRANT];

/** Default points for grant types (overridable per call). */
export const REWARD_POINTS: Record<RewardGrantType, number> = {
  [REWARD_GRANT.EMAIL_VERIFIED]: 10,
  [REWARD_GRANT.KYC_APPROVED]: 100,
  [REWARD_GRANT.BOT_FIRST_SUBSCRIPTION]: 150,
  [REWARD_GRANT.STAKING_OPENED]: 30,
  [REWARD_GRANT.STAKING_MATURED]: 50,
  [REWARD_GRANT.P2P_TRADE_COMPLETED]: 20,
  [REWARD_GRANT.TRAINING_ENROLLED]: 25,
  [REWARD_GRANT.TRAINING_SESSION_ATTENDED]: 40,
  [REWARD_GRANT.TRAINING_QUIZ_PASSED]: 60,
  [REWARD_GRANT.COMMUNITY_PROFILE_SETUP]: 20,
  [REWARD_GRANT.COMMUNITY_FIRST_POST]: 50,
  [REWARD_GRANT.COMMUNITY_POST_TEXT]: 25,
  [REWARD_GRANT.COMMUNITY_POST_IMAGE]: 40,
  [REWARD_GRANT.COMMUNITY_POST_VIDEO]: 60,
  [REWARD_GRANT.COMMUNITY_COMMENT]: 8,
  /** Horizon A3: like donné baissé (anti-farm). */
  [REWARD_GRANT.COMMUNITY_LIKE]: 1,
  [REWARD_GRANT.COMMUNITY_LIKE_RECEIVED]: 5,
  [REWARD_GRANT.COMMUNITY_SHARE]: 12,
  [REWARD_GRANT.COMMUNITY_BLOG_PUBLISH]: 100,
  [REWARD_GRANT.COMMUNITY_QUESTION]: 20,
  [REWARD_GRANT.COMMUNITY_ANSWER]: 25,
  [REWARD_GRANT.COMMUNITY_ANSWER_ACCEPTED]: 50,
  [REWARD_GRANT.COMMUNITY_ANSWER_UPVOTE]: 5,
  [REWARD_GRANT.COMMUNITY_LIVE_JOIN]: 35,
  [REWARD_GRANT.COMMUNITY_SIGNAL_PUBLISH]: 35,
  [REWARD_GRANT.COMMUNITY_SIGNAL_WIN]: 45,
  [REWARD_GRANT.COMMUNITY_TRADER_FOLLOW]: 2,
  [REWARD_GRANT.BOT_COPY_LEAD]: 15,
  [REWARD_GRANT.COMMUNITY_STORY_TEXT]: 15,
  [REWARD_GRANT.COMMUNITY_STORY_IMAGE]: 25,
  [REWARD_GRANT.COMMUNITY_STORY_VIDEO]: 35,
  [REWARD_GRANT.COMMUNITY_STORY_VIEW]: 2,
  [REWARD_GRANT.COMMUNITY_STORY_VIEW_RECEIVED]: 5,
  [REWARD_GRANT.COMMUNITY_TESTNET_STARTER]: 100_000,
};

/** Max BP credited per user per calendar month (UTC). */
export const REWARD_MONTHLY_EARN_CAP = 4000;

/** Plafonds journaliers par type (anti-spam communauté). */
export const COMMUNITY_REWARD_DAILY_CAPS: Partial<
  Record<RewardGrantType, number>
> = {
  [REWARD_GRANT.COMMUNITY_POST_TEXT]: 8,
  [REWARD_GRANT.COMMUNITY_POST_IMAGE]: 8,
  [REWARD_GRANT.COMMUNITY_POST_VIDEO]: 5,
  [REWARD_GRANT.COMMUNITY_COMMENT]: 30,
  [REWARD_GRANT.COMMUNITY_LIKE]: 50,
  [REWARD_GRANT.COMMUNITY_LIKE_RECEIVED]: 100,
  [REWARD_GRANT.COMMUNITY_SHARE]: 15,
  [REWARD_GRANT.COMMUNITY_BLOG_PUBLISH]: 3,
  [REWARD_GRANT.COMMUNITY_QUESTION]: 8,
  [REWARD_GRANT.COMMUNITY_ANSWER]: 20,
  [REWARD_GRANT.COMMUNITY_ANSWER_UPVOTE]: 40,
  [REWARD_GRANT.COMMUNITY_LIVE_JOIN]: 5,
  [REWARD_GRANT.COMMUNITY_SIGNAL_PUBLISH]: 5,
  [REWARD_GRANT.COMMUNITY_TRADER_FOLLOW]: 20,
  [REWARD_GRANT.BOT_COPY_LEAD]: 10,
  [REWARD_GRANT.COMMUNITY_STORY_TEXT]: 8,
  [REWARD_GRANT.COMMUNITY_STORY_IMAGE]: 8,
  [REWARD_GRANT.COMMUNITY_STORY_VIDEO]: 5,
  [REWARD_GRANT.COMMUNITY_STORY_VIEW]: 40,
  [REWARD_GRANT.COMMUNITY_STORY_VIEW_RECEIVED]: 80,
};

/** Future on-chain claim ratio - active in Phase 3 claim portal. */
export const REWARD_BP_PER_MCB_CLAIM = 100;

export const REWARD_SPEND = {
  P2P_FEE_DISCOUNT_15: {
    perkType: "p2p_fee_discount_15",
    costBp: 80,
    discountPercent: 15,
    validDays: 30,
  },
  BOT_RENEWAL_DISCOUNT_10: {
    perkType: "bot_renewal_discount_10",
    costBp: 200,
    discountPercent: 10,
    validDays: 14,
  },
  /** Community feed boost - not a lasting perk row; spent via boost-service. */
  COMMUNITY_POST_BOOST_24H: {
    perkType: "community_post_boost_24h",
    costBp: 80,
    discountPercent: 0,
    validDays: 1,
  },
} as const;

/** Horizon A4 boost product rules. */
export const COMMUNITY_POST_BOOST = {
  costBp: REWARD_SPEND.COMMUNITY_POST_BOOST_24H.costBp,
  hours: 24,
  maxActivePerUser: 1,
  maxPerDay: 3,
} as const;

/** Horizon B6 - engagement / tips in McB (like, comment, tip bar). */
export const COMMUNITY_ENGAGEMENT_MCB = {
  amounts: [1, 10, 20, 50] as const,
  maxPerDay: 200,
} as const;

/** @deprecated use COMMUNITY_ENGAGEMENT_MCB */
export const COMMUNITY_TIP_BP = COMMUNITY_ENGAGEMENT_MCB;

export type RewardSpendId = keyof typeof REWARD_SPEND;

export function rewardSpendOption(id: RewardSpendId) {
  return REWARD_SPEND[id];
}
