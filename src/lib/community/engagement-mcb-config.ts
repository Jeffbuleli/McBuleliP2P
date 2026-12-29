import { COMMUNITY_ENGAGEMENT_MCB } from "@/lib/reward-points-config";

/** McB offered when liking or commenting on a community post (min 1). */
export const COMMUNITY_ENGAGEMENT_MCB_AMOUNTS = COMMUNITY_ENGAGEMENT_MCB.amounts;

export type CommunityEngagementMcbAmount =
  (typeof COMMUNITY_ENGAGEMENT_MCB_AMOUNTS)[number];

export function isCommunityEngagementMcbAmount(
  n: number,
): n is CommunityEngagementMcbAmount {
  return (COMMUNITY_ENGAGEMENT_MCB_AMOUNTS as readonly number[]).includes(n);
}

/** Default when the client omits amount. */
export const COMMUNITY_ENGAGEMENT_MCB_DEFAULT = 1 as const;

export const COMMUNITY_ENGAGEMENT_MCB_MAX_PER_DAY =
  COMMUNITY_ENGAGEMENT_MCB.maxPerDay;