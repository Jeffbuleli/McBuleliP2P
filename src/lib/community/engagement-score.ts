/**
 * Community interest / virality score (time-decayed).
 * Tips count as strong attention signals; boost is a separate feed pin.
 */

export type EngagementCounters = {
  likeCount?: number | null;
  commentCount?: number | null;
  shareCount?: number | null;
  viewCount?: number | null;
  tipBpTotal?: number | null;
  tipMcbTotal?: number | string | null;
};

/** Weights for organic interest signals. */
export const ENGAGEMENT_WEIGHTS = {
  like: 0,
  comment: 0,
  share: 2,
  view: 0.25,
  tipBp: 0,
  tipMcb: 1,
} as const;

/** McB on post: tips + legacy likes/comments counted as 1 McB each. */
export function postMcbTokenTotal(c: EngagementCounters): number {
  const tipMcb = Number(c.tipMcbTotal ?? 0) || 0;
  return (
    tipMcb +
    (c.likeCount ?? 0) +
    (c.commentCount ?? 0)
  );
}

export function rawEngagement(c: EngagementCounters): number {
  const tokens = postMcbTokenTotal(c);
  return (
    tokens * ENGAGEMENT_WEIGHTS.tipMcb +
    (c.shareCount ?? 0) * ENGAGEMENT_WEIGHTS.share +
    (c.viewCount ?? 0) * ENGAGEMENT_WEIGHTS.view
  );
}

export function computeTrendingScore(
  row: EngagementCounters & {
    publishedAt: Date | null;
    createdAt: Date;
  },
): number {
  const published = row.publishedAt ?? row.createdAt;
  const hours = Math.max((Date.now() - published.getTime()) / 3_600_000, 1);
  return rawEngagement(row) / Math.pow(hours, 1.5);
}
