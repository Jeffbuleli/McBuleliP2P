/** McB offered when liking or commenting on a community post (min 1). */
/** Fireside-style: flat 1 McB per like / comment (optional higher tiers later). */
export const COMMUNITY_ENGAGEMENT_MCB_AMOUNTS = [1] as const;

export type CommunityEngagementMcbAmount =
  (typeof COMMUNITY_ENGAGEMENT_MCB_AMOUNTS)[number];

export function isCommunityEngagementMcbAmount(
  n: number,
): n is CommunityEngagementMcbAmount {
  return (COMMUNITY_ENGAGEMENT_MCB_AMOUNTS as readonly number[]).includes(n);
}

/** Default when the client omits amount. */
export const COMMUNITY_ENGAGEMENT_MCB_DEFAULT = 1 as const;