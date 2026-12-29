import { eq, sql } from "drizzle-orm";
import { communityPosts, getDb } from "@/db";
import { ensureUserMcbUtilityCutover } from "@/lib/mcb-bp-migration-service";
import {
  COMMUNITY_ENGAGEMENT_MCB_DEFAULT,
  isCommunityEngagementMcbAmount,
} from "@/lib/community/engagement-mcb-config";
import { isMcbUtilityLedgerEnabled } from "@/lib/mcb-utility-config";
import {
  getMcbUtilityBalance,
  tryPeerTransferMcbUtility,
} from "@/lib/mcb-utility-service";
import { createUserNotification } from "@/lib/notifications-service";

export type PayEngagementMcbResult =
  | { ok: true; amountMcb: number; tipperBalance: number; tipMcbTotal: number }
  | { ok: false; code: string };

export async function payPostEngagementMcb(args: {
  payerId: string;
  recipientId: string;
  postId: string;
  amountMcb?: number;
  kind: "like" | "comment" | "tip";
}): Promise<PayEngagementMcbResult> {
  if (!isMcbUtilityLedgerEnabled()) {
    return { ok: false, code: "mcb_ledger_disabled" };
  }
  await ensureUserMcbUtilityCutover(args.payerId);
  await ensureUserMcbUtilityCutover(args.recipientId);

  const amountMcb = args.amountMcb ?? COMMUNITY_ENGAGEMENT_MCB_DEFAULT;
  if (!isCommunityEngagementMcbAmount(amountMcb)) {
    return { ok: false, code: "engagement_invalid_mcb_amount" };
  }
  if (args.payerId === args.recipientId) {
    return { ok: false, code: "engagement_self" };
  }

  const bal = await getMcbUtilityBalance(args.payerId);
  if (bal + 1e-9 < amountMcb) {
    return { ok: false, code: "engagement_insufficient_mcb" };
  }

  const xfer = await tryPeerTransferMcbUtility({
    fromUserId: args.payerId,
    toUserId: args.recipientId,
    amountMcb,
    memo: `community_${args.kind}:${args.postId}`,
  });
  if (!xfer.ok) {
    return { ok: false, code: xfer.message };
  }

  const db = getDb();
  const [tipped] = await db
    .update(communityPosts)
    .set({
      tipMcbTotal: sql`coalesce(${communityPosts.tipMcbTotal}, 0)::numeric + ${String(amountMcb)}::numeric`,
      updatedAt: new Date(),
    })
    .where(eq(communityPosts.id, args.postId))
    .returning({ tipMcbTotal: communityPosts.tipMcbTotal });

  void createUserNotification({
    userId: args.recipientId,
    kind: "community_tip",
    payload: {
      amount: amountMcb,
      amountMcb: true,
      fromUserId: args.payerId,
      postId: args.postId,
      engagementKind: args.kind,
    },
  }).catch(() => {});

  return {
    ok: true,
    amountMcb,
    tipperBalance: xfer.senderBalance,
    tipMcbTotal: Number(tipped?.tipMcbTotal ?? amountMcb),
  };
}

/** McB to comment author; post `tipMcbTotal` still grows (trending). */
export async function payCommentEngagementMcb(args: {
  payerId: string;
  recipientId: string;
  postId: string;
  commentId: string;
  amountMcb?: number;
  kind: "comment_like";
}): Promise<PayEngagementMcbResult> {
  if (!isMcbUtilityLedgerEnabled()) {
    return { ok: false, code: "mcb_ledger_disabled" };
  }
  await ensureUserMcbUtilityCutover(args.payerId);
  await ensureUserMcbUtilityCutover(args.recipientId);

  const amountMcb = args.amountMcb ?? COMMUNITY_ENGAGEMENT_MCB_DEFAULT;
  if (!isCommunityEngagementMcbAmount(amountMcb)) {
    return { ok: false, code: "engagement_invalid_mcb_amount" };
  }
  if (args.payerId === args.recipientId) {
    return { ok: false, code: "engagement_self" };
  }

  const bal = await getMcbUtilityBalance(args.payerId);
  if (bal + 1e-9 < amountMcb) {
    return { ok: false, code: "engagement_insufficient_mcb" };
  }

  const xfer = await tryPeerTransferMcbUtility({
    fromUserId: args.payerId,
    toUserId: args.recipientId,
    amountMcb,
    memo: `community_${args.kind}:${args.postId}:${args.commentId}`,
  });
  if (!xfer.ok) {
    return { ok: false, code: xfer.message };
  }

  const db = getDb();
  const [tipped] = await db
    .update(communityPosts)
    .set({
      tipMcbTotal: sql`coalesce(${communityPosts.tipMcbTotal}, 0)::numeric + ${String(amountMcb)}::numeric`,
      updatedAt: new Date(),
    })
    .where(eq(communityPosts.id, args.postId))
    .returning({ tipMcbTotal: communityPosts.tipMcbTotal });

  void createUserNotification({
    userId: args.recipientId,
    kind: "community_tip",
    payload: {
      amount: amountMcb,
      amountMcb: true,
      fromUserId: args.payerId,
      postId: args.postId,
      commentId: args.commentId,
      engagementKind: args.kind,
    },
  }).catch(() => {});

  return {
    ok: true,
    amountMcb,
    tipperBalance: xfer.senderBalance,
    tipMcbTotal: Number(tipped?.tipMcbTotal ?? amountMcb),
  };
}