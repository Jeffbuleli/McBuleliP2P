import { and, asc, desc, eq, gt, gte, ilike, inArray, isNull, lt, or, sql } from "drizzle-orm";
import {
  academyTrainingEvents,
  communityComments,
  communityLikes,
  communityPostViews,
  communityPosts,
  communityReports,
  communityTraderFollows,
  communityUserBlocks,
  communityUserProfiles,
  getDb,
  users,
} from "@/db";
import { communityEnabled, COMMUNITY_FEED_PAGE_SIZE } from "@/lib/community/config";
import { computeRulesQualityScore } from "@/lib/community/quality-score";
import {
  computeTrendingScore,
  ENGAGEMENT_WEIGHTS,
} from "@/lib/community/engagement-score";
import {
  payCommentEngagementMcb,
  payPostEngagementMcb,
} from "@/lib/community/engagement-mcb-pay";
import {
  COMMUNITY_ENGAGEMENT_MCB_DEFAULT,
  isCommunityEngagementMcbAmount,
} from "@/lib/community/engagement-mcb-config";
import {
  isUtilityTag,
  utilityTagFromContentKind,
} from "@/lib/community/utility-tags";
import {
  notifyCommunityComment,
  notifyCommunityLike,
} from "@/lib/community/community-notifications";
import { getPostMediaViews } from "@/lib/community/media-engagement-service";
import type { MediaItemView } from "@/lib/community/media-engagement-service";
import {
  ensureCommunityProfile,
  getAuthorsMap,
  type CommunityAuthorView,
} from "@/lib/community/profile-service";
import { ensureCommunitySchema } from "@/lib/community/community-schema";

async function ensureFeedReady(): Promise<void> {
  await ensureCommunitySchema();
}

const TRENDING_WINDOW_MS = 48 * 60 * 60 * 1000;

function trendingScoreSql() {
  const w = ENGAGEMENT_WEIGHTS;
  const mcbTokens = sql`(
    coalesce(${communityPosts.tipMcbTotal}, 0)::double precision
    + ${communityPosts.likeCount}::double precision
    + ${communityPosts.commentCount}::double precision
  )`;
  return sql`(
    (
      ${mcbTokens} * ${w.tipMcb}
      + ${communityPosts.shareCount} * ${w.share}
      + ${communityPosts.viewCount} * ${w.view}
    )::double precision
    / power(
      greatest(
        extract(epoch from (now() - coalesce(${communityPosts.publishedAt}, ${communityPosts.createdAt}))) / 3600.0,
        1.0
      ),
      1.5
    )
  )`;
}

const FOR_YOU_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

function computeForYouScore(args: {
  row: (typeof communityPosts.$inferSelect);
  authorRep: number;
  isFollowed: boolean;
  isViewed: boolean;
}): number {
  const trending = computeTrendingScore({
    likeCount: args.row.likeCount,
    commentCount: args.row.commentCount,
    shareCount: args.row.shareCount,
    viewCount: args.row.viewCount,
    tipBpTotal: args.row.tipBpTotal,
    tipMcbTotal: args.row.tipMcbTotal,
    publishedAt: args.row.publishedAt,
    createdAt: args.row.createdAt,
  });
  return (
    (args.isFollowed ? 48 : 0) +
    (args.isViewed ? -32 : 0) +
    trending * 0.85 +
    Math.min(args.authorRep / 4, 28) +
    ((args.row.mediaIds?.length ?? 0) > 0 ? 6 : 0)
  );
}
import {
  type FeedComposerKind,
  isFeedComposerKind,
  minBodyLengthForKind,
} from "@/lib/community/composer-config";
import {
  parseFormationPostMeta,
  type FormationPostMeta,
} from "@/lib/community/formation-post-meta";
import {
  parseBotTemplatePostMeta,
  type BotTemplatePostMeta,
} from "@/lib/community/bot-template-post-meta";
import { moderateCommunityText } from "@/lib/community/moderation-service";
import {
  grantCommunityPostPublished,
  grantCommunityRepost,
  grantCommunityShare,
} from "@/lib/community/rewards-service";

const POST_COOLDOWN_MS = 30_000;

export type PublicPostShareView = {
  id: string;
  body: string;
  authorHandle: string;
  authorDisplayName: string;
  authorAvatarUrl: string | null;
  imageUrl: string | null;
  mediaKind: "image" | "video" | null;
  likeCount: number;
  commentCount: number;
  viewCount: number;
  publishedAt: string;
  /** In-app path to open after login (formation join or post detail). */
  appReturnPath: string;
};

export type FeedPostView = {
  id: string;
  body: string;
  postType: string;
  contentKind: string;
  utilityTag?: string;
  qualityScore?: number;
  boostedUntil?: string | null;
  formationMeta?: FormationPostMeta | null;
  botTemplateMeta?: BotTemplatePostMeta | null;
  likeCount: number;
  commentCount: number;
  shareCount: number;
  viewCount: number;
  tipBpTotal?: number;
  tipMcbTotal?: number;
  publishedAt: string;
  author: CommunityAuthorView;
  media: MediaItemView[];
  status?: string;
  likedByMe: boolean;
  bpEarned?: number;
  /** Original post id when this card is an internal repost. */
  repostOfId?: string | null;
  /** Embedded original (X-style repost / LinkedIn reshare). */
  repostOf?: FeedPostView | null;
  /** Viewer already republished this post. */
  repostedByMe?: boolean;
};

function resolveBotTemplateMeta(row: {
  contentKind: string | null;
  meta: unknown;
}): BotTemplatePostMeta | null {
  if (row.contentKind === "bot_template") {
    return parseBotTemplatePostMeta(row.meta);
  }
  return null;
}

function resolveFormationMeta(row: {
  contentKind: string | null;
  meta: unknown;
  body: string;
}): FormationPostMeta | null {
  if (row.contentKind === "formation" || row.body.includes("Annonce · Formation")) {
    return parseFormationPostMeta(row.meta, row.body);
  }
  return null;
}

export function parseRepostOfId(meta: unknown): string | null {
  if (!meta || typeof meta !== "object") return null;
  const v = (meta as Record<string, unknown>).repostOf;
  if (typeof v !== "string") return null;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v)) {
    return null;
  }
  return v;
}

function rowToFeedPost(
  r: {
    id: string;
    body: string;
    postType: string;
    contentKind: string | null;
    utilityTag?: string | null;
    qualityScore?: number | null;
    boostedUntil?: Date | null;
    meta: unknown;
    status: string;
    likeCount: number;
    commentCount: number;
    shareCount: number;
    viewCount: number;
    tipBpTotal?: number | null;
    tipMcbTotal?: string | number | null;
    publishedAt: Date | null;
    createdAt: Date;
    authorId: string;
    mediaIds: string[] | null;
  },
  author: CommunityAuthorView,
  media: MediaItemView[],
  likedByMe: boolean,
): FeedPostView {
  return {
    id: r.id,
    body: r.body,
    postType: r.postType,
    contentKind: r.contentKind ?? "news",
    utilityTag: r.utilityTag ?? "create",
    qualityScore: r.qualityScore ?? 50,
    boostedUntil: r.boostedUntil?.toISOString?.() ?? null,
    formationMeta: resolveFormationMeta(r),
    botTemplateMeta: resolveBotTemplateMeta(r),
    status: r.status,
    likeCount: r.likeCount,
    commentCount: r.commentCount,
    shareCount: r.shareCount,
    viewCount: r.viewCount ?? 0,
    tipBpTotal: r.tipBpTotal ?? 0,
    tipMcbTotal: Number(r.tipMcbTotal ?? 0),
    publishedAt: (r.publishedAt ?? r.createdAt).toISOString(),
    author,
    media,
    likedByMe,
    repostOfId: parseRepostOfId(r.meta),
    repostOf: null,
    repostedByMe: false,
  };
}

async function hydrateReposts(
  posts: FeedPostView[],
  viewerId: string | null,
): Promise<FeedPostView[]> {
  if (posts.length === 0) return posts;
  const db = getDb();
  const originalIds = [
    ...new Set(
      posts
        .map((p) => p.repostOfId)
        .filter((id): id is string => typeof id === "string"),
    ),
  ];

  const originals = new Map<string, FeedPostView>();
  if (originalIds.length > 0) {
    const rows = await db
      .select()
      .from(communityPosts)
      .where(inArray(communityPosts.id, originalIds));
    const authors = await getAuthorsMap(
      rows.map((r) => r.authorId).filter(Boolean),
    );
    for (const r of rows) {
      if (r.status === "deleted") continue;
      const author = authors.get(r.authorId);
      if (!author) continue;
      const media = await getPostMediaViews(r.id, r.mediaIds, viewerId);
      const view = rowToFeedPost(r, author, media, false);
      // One-level embed only (no nested repost chain in the card).
      view.repostOfId = null;
      view.repostOf = null;
      originals.set(r.id, view);
    }
  }

  let myRepostTargets = new Set<string>();
  if (viewerId) {
    const mine = await db
      .select({ meta: communityPosts.meta })
      .from(communityPosts)
      .where(
        and(
          eq(communityPosts.authorId, viewerId),
          eq(communityPosts.status, "published"),
          sql`${communityPosts.meta}->>'repostOf' is not null`,
        ),
      )
      .limit(200);
    myRepostTargets = new Set(
      mine
        .map((r) => parseRepostOfId(r.meta))
        .filter((id): id is string => !!id),
    );
  }

  return posts.map((p) => ({
    ...p,
    repostOf: p.repostOfId ? originals.get(p.repostOfId) ?? null : null,
    repostedByMe: myRepostTargets.has(p.repostOfId ?? p.id),
  }));
}

async function blockedUserIds(viewerId: string): Promise<Set<string>> {
  const db = getDb();
  const rows = await db
    .select({ blockedId: communityUserBlocks.blockedId })
    .from(communityUserBlocks)
    .where(eq(communityUserBlocks.blockerId, viewerId));
  return new Set(rows.map((r) => r.blockedId));
}

async function assertNotBlocked(
  viewerId: string,
  authorId: string,
): Promise<boolean> {
  const db = getDb();
  const [row] = await db
    .select({ id: communityUserBlocks.id })
    .from(communityUserBlocks)
    .where(
      and(
        eq(communityUserBlocks.blockerId, viewerId),
        eq(communityUserBlocks.blockedId, authorId),
      ),
    )
    .limit(1);
  return !row;
}

async function listForYouFeedPosts(args: {
  viewerId: string | null;
  cursor?: string | null;
  limit?: number;
}): Promise<{ posts: FeedPostView[]; nextCursor: string | null }> {
  await ensureFeedReady();
  const limit = Math.min(args.limit ?? COMMUNITY_FEED_PAGE_SIZE, 40);
  const db = getDb();
  const viewerId = args.viewerId!;
  const blocked = await blockedUserIds(viewerId);

  let cursorScore: number | null = null;
  let cursorId: string | null = null;
  if (args.cursor) {
    try {
      const parsed = JSON.parse(
        Buffer.from(args.cursor, "base64url").toString("utf8"),
      ) as { s?: number; id: string };
      if (typeof parsed.s === "number") cursorScore = parsed.s;
      cursorId = parsed.id;
    } catch {
      cursorScore = null;
      cursorId = null;
    }
  }

  const since = new Date(Date.now() - FOR_YOU_WINDOW_MS);
  const rows = await db
    .select()
    .from(communityPosts)
    .where(
      and(
        eq(communityPosts.status, "published"),
        gte(
          sql`coalesce(${communityPosts.publishedAt}, ${communityPosts.createdAt})`,
          since,
        ),
      ),
    )
    .orderBy(desc(communityPosts.publishedAt))
    .limit(120);

  const follows = await db
    .select({ traderId: communityTraderFollows.traderId })
    .from(communityTraderFollows)
    .where(eq(communityTraderFollows.followerId, viewerId));
  const followedSet = new Set(follows.map((f) => f.traderId));

  const viewedRows = await db
    .select({ postId: communityPostViews.postId })
    .from(communityPostViews)
    .where(eq(communityPostViews.viewerId, viewerId));
  const viewedSet = new Set(viewedRows.map((v) => v.postId));

  const authorIds = [...new Set(rows.map((r) => r.authorId))];
  const authors = await getAuthorsMap(authorIds);

  const scored = rows
    .filter((r) => !blocked.has(r.authorId) && authors.has(r.authorId))
    .map((r) => {
      const author = authors.get(r.authorId)!;
      const score = computeForYouScore({
        row: r,
        authorRep: author.reputationScore ?? 0,
        isFollowed: followedSet.has(r.authorId),
        isViewed: viewedSet.has(r.id),
      });
      return { row: r, score, author };
    })
    .sort((a, b) => {
      const ds = b.score - a.score;
      if (ds !== 0) return ds;
      return b.row.id.localeCompare(a.row.id);
    });

  const filtered =
    cursorScore !== null && cursorId
      ? scored.filter(
          (item) =>
            item.score < cursorScore! ||
            (item.score === cursorScore && item.row.id < cursorId!),
        )
      : scored;

  const page = filtered.slice(0, limit);
  const postIds = page.map((p) => p.row.id);
  let likedSet = new Set<string>();
  if (postIds.length) {
    const likes = await db
      .select({ targetId: communityLikes.targetId })
      .from(communityLikes)
      .where(
        and(
          eq(communityLikes.userId, viewerId),
          eq(communityLikes.targetType, "post"),
          inArray(communityLikes.targetId, postIds),
        ),
      );
    likedSet = new Set(likes.map((l) => l.targetId));
  }

  const posts: FeedPostView[] = [];
  for (const { row, author } of page) {
    const media = await getPostMediaViews(row.id, row.mediaIds, viewerId);
    posts.push(rowToFeedPost(row, author, media, likedSet.has(row.id)));
  }

  const hydrated = await hydrateReposts(posts, viewerId);

  let nextCursor: string | null = null;
  if (filtered.length > limit) {
    const last = page[page.length - 1];
    if (last) {
      nextCursor = Buffer.from(
        JSON.stringify({ s: last.score, id: last.row.id }),
        "utf8",
      ).toString("base64url");
    }
  }

  return { posts: hydrated, nextCursor };
}

export async function listFeedPosts(args: {
  viewerId: string | null;
  cursor?: string | null;
  limit?: number;
  sort?: "recent" | "popular" | "trending" | "following" | "for_you";
  utilityTag?: string | null;
}): Promise<{ posts: FeedPostView[]; nextCursor: string | null }> {
  if (!communityEnabled()) return { posts: [], nextCursor: null };
  await ensureFeedReady();

  if (args.sort === "for_you") {
    if (!args.viewerId) {
      return listFeedPosts({ ...args, sort: "trending" });
    }
    return listForYouFeedPosts(args);
  }

  const limit = Math.min(args.limit ?? COMMUNITY_FEED_PAGE_SIZE, 40);
  const db = getDb();
  const blocked = args.viewerId
    ? await blockedUserIds(args.viewerId)
    : new Set<string>();

  let cursorDate: Date | null = null;
  let cursorId: string | null = null;
  let cursorScore: number | null = null;
  if (args.cursor) {
    try {
      const parsed = JSON.parse(
        Buffer.from(args.cursor, "base64url").toString("utf8"),
      ) as { t?: string; s?: number; id: string };
      cursorId = parsed.id;
      if (args.sort === "trending" && typeof parsed.s === "number") {
        cursorScore = parsed.s;
      } else if (parsed.t) {
        cursorDate = new Date(parsed.t);
      }
    } catch {
      cursorDate = null;
      cursorId = null;
      cursorScore = null;
    }
  }

  const conditions = [eq(communityPosts.status, "published")];

  if (args.utilityTag) {
    conditions.push(eq(communityPosts.utilityTag, args.utilityTag));
  }

  if (args.sort === "trending") {
    conditions.push(
      gte(
        sql`coalesce(${communityPosts.publishedAt}, ${communityPosts.createdAt})`,
        new Date(Date.now() - TRENDING_WINDOW_MS),
      ),
    );
  }

  if (args.sort === "following") {
    if (!args.viewerId) return { posts: [], nextCursor: null };
    const follows = await db
      .select({ traderId: communityTraderFollows.traderId })
      .from(communityTraderFollows)
      .where(eq(communityTraderFollows.followerId, args.viewerId));
    const authorIds = follows.map((f) => f.traderId);
    if (!authorIds.length) return { posts: [], nextCursor: null };
    conditions.push(inArray(communityPosts.authorId, authorIds));
  }

  if (args.sort === "trending" && cursorScore !== null && cursorId) {
    const score = trendingScoreSql();
    conditions.push(
      or(
        sql`${score} < ${cursorScore}`,
        and(sql`${score} = ${cursorScore}`, lt(communityPosts.id, cursorId)),
      )!,
    );
  } else if (cursorDate && cursorId) {
    conditions.push(
      or(
        lt(communityPosts.publishedAt, cursorDate),
        and(
          eq(communityPosts.publishedAt, cursorDate),
          lt(communityPosts.id, cursorId),
        ),
      )!,
    );
  }

  const orderBy =
    args.sort === "trending"
      ? [
          sql`case when ${communityPosts.boostedUntil} is not null and ${communityPosts.boostedUntil} > now() then 1 else 0 end desc`,
          desc(trendingScoreSql()),
          desc(communityPosts.id),
        ]
      : args.sort === "popular"
        ? [
            sql`case when ${communityPosts.boostedUntil} is not null and ${communityPosts.boostedUntil} > now() then 1 else 0 end desc`,
            desc(
              sql`(
                ${communityPosts.likeCount}
                + ${communityPosts.commentCount}
                + coalesce(${communityPosts.tipBpTotal}, 0) / 25
                + coalesce(${communityPosts.tipMcbTotal}, 0)::double precision
              )`,
            ),
            desc(communityPosts.publishedAt),
          ]
        : [
            sql`case when ${communityPosts.boostedUntil} is not null and ${communityPosts.boostedUntil} > now() then 1 else 0 end desc`,
            desc(communityPosts.publishedAt),
            desc(communityPosts.id),
          ];

  const rows = await db
    .select()
    .from(communityPosts)
    .where(and(...conditions))
    .orderBy(...orderBy)
    .limit(limit + 1);

  const slice = rows.slice(0, limit);
  const authorIds = slice
    .map((r) => r.authorId)
    .filter((id) => !blocked.has(id));
  const authors = await getAuthorsMap(authorIds);

  const postIds = slice.map((r) => r.id);
  let likedSet = new Set<string>();
  if (args.viewerId && postIds.length) {
    const likes = await db
      .select({ targetId: communityLikes.targetId })
      .from(communityLikes)
      .where(
        and(
          eq(communityLikes.userId, args.viewerId),
          eq(communityLikes.targetType, "post"),
          inArray(communityLikes.targetId, postIds),
        ),
      );
    likedSet = new Set(likes.map((l) => l.targetId));
  }

  const posts: FeedPostView[] = [];
  for (const r of slice) {
    if (blocked.has(r.authorId)) continue;
    const author = authors.get(r.authorId);
    if (!author) continue;
    const media = await getPostMediaViews(r.id, r.mediaIds, args.viewerId);
    posts.push(rowToFeedPost(r, author, media, likedSet.has(r.id)));
  }

  let nextCursor: string | null = null;
  if (rows.length > limit) {
    const last = slice[slice.length - 1];
    if (last) {
      nextCursor = Buffer.from(
        JSON.stringify(
          args.sort === "trending"
            ? {
                s: computeTrendingScore({
                  likeCount: last.likeCount,
                  commentCount: last.commentCount,
                  shareCount: last.shareCount,
                  viewCount: last.viewCount,
                  tipBpTotal: last.tipBpTotal,
                  tipMcbTotal: Number(last.tipMcbTotal ?? 0),
                  publishedAt: last.publishedAt,
                  createdAt: last.createdAt,
                }),
                id: last.id,
              }
            : {
                t: (last.publishedAt ?? last.createdAt).toISOString(),
                id: last.id,
              },
        ),
        "utf8",
      ).toString("base64url");
    }
  }

  return {
    posts: await hydrateReposts(posts, args.viewerId),
    nextCursor,
  };
}

/** Formation / Academy announcements only. */
export async function listFormationPosts(args: {
  viewerId: string | null;
  cursor?: string | null;
  limit?: number;
}): Promise<{ posts: FeedPostView[]; nextCursor: string | null }> {
  if (!communityEnabled()) return { posts: [], nextCursor: null };
  await ensureFeedReady();

  const limit = Math.min(args.limit ?? COMMUNITY_FEED_PAGE_SIZE, 40);
  const db = getDb();
  const blocked = args.viewerId
    ? await blockedUserIds(args.viewerId)
    : new Set<string>();

  let cursorDate: Date | null = null;
  let cursorId: string | null = null;
  if (args.cursor) {
    try {
      const parsed = JSON.parse(
        Buffer.from(args.cursor, "base64url").toString("utf8"),
      ) as { t: string; id: string };
      cursorDate = new Date(parsed.t);
      cursorId = parsed.id;
    } catch {
      cursorDate = null;
    }
  }

  const formationStartAt = sql`coalesce((${communityPosts.meta}->>'startDate')::timestamptz, ${communityPosts.publishedAt})`;

  const conditions = [
    eq(communityPosts.status, "published"),
    eq(communityPosts.contentKind, "formation"),
  ];

  if (cursorDate && cursorId) {
    conditions.push(
      or(
        gt(formationStartAt, cursorDate),
        and(eq(formationStartAt, cursorDate), gt(communityPosts.id, cursorId)),
      )!,
    );
  }

  const rows = await db
    .select()
    .from(communityPosts)
    .where(and(...conditions))
    .orderBy(asc(formationStartAt), asc(communityPosts.id))
    .limit(limit + 1);

  const slice = rows.slice(0, limit);
  const authorIds = [...new Set(slice.map((r) => r.authorId))];
  const authors = await getAuthorsMap(authorIds);

  const postIds = slice.map((r) => r.id);
  let likedSet = new Set<string>();
  if (args.viewerId && postIds.length) {
    const likes = await db
      .select({ targetId: communityLikes.targetId })
      .from(communityLikes)
      .where(
        and(
          eq(communityLikes.userId, args.viewerId),
          eq(communityLikes.targetType, "post"),
          inArray(communityLikes.targetId, postIds),
        ),
      );
    likedSet = new Set(likes.map((l) => l.targetId));
  }

  const posts: FeedPostView[] = [];
  for (const r of slice) {
    if (blocked.has(r.authorId)) continue;
    const author = authors.get(r.authorId);
    if (!author) continue;
    const media = await getPostMediaViews(r.id, r.mediaIds, args.viewerId);
    posts.push(rowToFeedPost(r, author, media, likedSet.has(r.id)));
  }

  let nextCursor: string | null = null;
  if (rows.length > limit) {
    const last = slice[slice.length - 1];
    const lastStart =
      parseFormationPostMeta(last?.meta, last?.body)?.startDate ??
      last?.publishedAt?.toISOString();
    if (lastStart && last?.id) {
      nextCursor = Buffer.from(
        JSON.stringify({
          t: lastStart,
          id: last.id,
        }),
        "utf8",
      ).toString("base64url");
    }
  }

  return { posts, nextCursor };
}

/** 1 lecture = 1 membre connecté ouvrant la page détail (1× par personne). */
export async function recordPostView(args: {
  postId: string;
  viewerId: string;
}): Promise<{ viewCount: number; recorded: boolean }> {
  await ensureFeedReady();
  const db = getDb();
  const inserted = await db
    .insert(communityPostViews)
    .values({ postId: args.postId, viewerId: args.viewerId })
    .onConflictDoNothing()
    .returning({ postId: communityPostViews.postId });

  if (!inserted.length) {
    const [current] = await db
      .select({ viewCount: communityPosts.viewCount })
      .from(communityPosts)
      .where(eq(communityPosts.id, args.postId))
      .limit(1);
    return { viewCount: current?.viewCount ?? 0, recorded: false };
  }

  const [row] = await db
    .update(communityPosts)
    .set({ viewCount: sql`${communityPosts.viewCount} + 1` })
    .where(
      and(
        eq(communityPosts.id, args.postId),
        eq(communityPosts.status, "published"),
      ),
    )
    .returning({ viewCount: communityPosts.viewCount });

  return { viewCount: row?.viewCount ?? 0, recorded: true };
}

export async function createFeedPost(args: {
  authorId: string;
  body: string;
  postType?: "text" | "image" | "video";
  contentKind?: FeedComposerKind;
  utilityTag?: string;
  mediaIds?: string[];
}): Promise<
  | {
      ok: true;
      post: FeedPostView;
      bpGranted: { granted: boolean; points: number };
    }
  | { ok: false; error: string }
> {
  if (!communityEnabled()) return { ok: false, error: "community_disabled" };
  await ensureFeedReady();

  const body = args.body.trim();
  const contentKind =
    args.contentKind && isFeedComposerKind(args.contentKind)
      ? args.contentKind
      : "news";
  const utilityTag = isUtilityTag(args.utilityTag ?? "")
    ? args.utilityTag!
    : utilityTagFromContentKind(contentKind);
  const minLen = minBodyLengthForKind(contentKind);
  if (body.length < minLen || body.length > 4000) {
    return { ok: false, error: "community_post_length" };
  }

  const db = getDb();
  const [recent] = await db
    .select({ createdAt: communityPosts.createdAt })
    .from(communityPosts)
    .where(eq(communityPosts.authorId, args.authorId))
    .orderBy(desc(communityPosts.createdAt))
    .limit(1);

  if (
    recent &&
    Date.now() - recent.createdAt.getTime() < POST_COOLDOWN_MS
  ) {
    return { ok: false, error: "community_post_cooldown" };
  }

  const moderation = await moderateCommunityText(body);
  if (!moderation.allowed) {
    return { ok: false, error: "community_content_blocked" };
  }

  const kind =
    args.postType === "video"
      ? "video"
      : args.postType === "image" || args.mediaIds?.length
        ? "image"
        : "text";

  await ensureCommunityProfile(args.authorId);

  const [authorUser] = await db
    .select({
      kycStatus: users.kycStatus,
      emailVerifiedAt: users.emailVerifiedAt,
    })
    .from(users)
    .where(eq(users.id, args.authorId))
    .limit(1);

  const quality = computeRulesQualityScore({
    body,
    authorKycApproved: authorUser?.kycStatus === "approved",
    authorEmailVerified: !!authorUser?.emailVerifiedAt,
  });

  const now = new Date();
  const [row] = await db
    .insert(communityPosts)
    .values({
      authorId: args.authorId,
      body,
      postType: kind,
      contentKind,
      utilityTag,
      qualityScore: quality.score,
      qualitySource: quality.source,
      status: "published",
      mediaIds: args.mediaIds?.length ? args.mediaIds : null,
      publishedAt: now,
    })
    .returning();

  if (!row) return { ok: false, error: "community_post_failed" };

  if (moderation.reviewQueue) {
    await reportCommunityContent({
      reporterId: args.authorId,
      targetType: "post",
      targetId: row.id,
      reason: "ai_review",
      details: `score=${moderation.score.toFixed(2)} categories=${moderation.categories.join(",")}`,
    });
  }

  await db
    .update(communityUserProfiles)
    .set({ postsCount: sql`${communityUserProfiles.postsCount} + 1` })
    .where(eq(communityUserProfiles.userId, args.authorId));

  const bp = await grantCommunityPostPublished({
    userId: args.authorId,
    postId: row.id,
    kind,
    bodyLength: body.length,
    qualityScore: quality.score,
  });

  const author = await ensureCommunityProfile(args.authorId);
  const media = await getPostMediaViews(row.id, row.mediaIds, args.authorId);

  return {
    ok: true,
    bpGranted: { granted: bp.granted, points: bp.points },
    post: {
      id: row.id,
      body: row.body,
      postType: row.postType,
      contentKind: row.contentKind ?? "news",
      utilityTag: row.utilityTag ?? utilityTag,
      qualityScore: row.qualityScore ?? quality.score,
      status: row.status,
      likeCount: 0,
      commentCount: 0,
      shareCount: 0,
      viewCount: 0,
      publishedAt: now.toISOString(),
      author,
      media,
      likedByMe: false,
      bpEarned: bp.granted ? bp.points : undefined,
    },
  };
}

export async function deleteFeedPost(args: {
  postId: string;
  userId: string;
}): Promise<{ ok: boolean; error?: string }> {
  await ensureFeedReady();
  const db = getDb();
  const [post] = await db
    .select()
    .from(communityPosts)
    .where(eq(communityPosts.id, args.postId))
    .limit(1);

  if (!post) return { ok: false, error: "not_found" };
  if (post.authorId !== args.userId) {
    return { ok: false, error: "forbidden" };
  }

  await db
    .update(communityPosts)
    .set({ status: "removed", updatedAt: new Date() })
    .where(eq(communityPosts.id, args.postId));

  await db
    .update(academyTrainingEvents)
    .set({ communityPostId: null, updatedAt: new Date() })
    .where(eq(academyTrainingEvents.communityPostId, args.postId));

  await db
    .update(communityUserProfiles)
    .set({
      postsCount: sql`GREATEST(0, ${communityUserProfiles.postsCount} - 1)`,
    })
    .where(eq(communityUserProfiles.userId, post.authorId));

  return { ok: true };
}

export async function hideFeedPost(args: {
  postId: string;
  userId: string;
  hidden: boolean;
}): Promise<{ ok: boolean; error?: string }> {
  await ensureFeedReady();
  const db = getDb();
  const [post] = await db
    .select()
    .from(communityPosts)
    .where(eq(communityPosts.id, args.postId))
    .limit(1);

  if (!post) return { ok: false, error: "not_found" };
  if (post.authorId !== args.userId) return { ok: false, error: "forbidden" };
  if (post.status === "removed") return { ok: false, error: "removed" };

  await db
    .update(communityPosts)
    .set({
      status: args.hidden ? "hidden" : "published",
      updatedAt: new Date(),
    })
    .where(eq(communityPosts.id, args.postId));

  return { ok: true };
}

export async function listAuthorFeedPosts(args: {
  authorId: string;
  viewerId: string | null;
  q?: string;
  utilityTag?: string | null;
  cursor?: string | null;
  limit?: number;
  includeHidden?: boolean;
}): Promise<{ posts: FeedPostView[]; nextCursor: string | null }> {
  if (!communityEnabled()) return { posts: [], nextCursor: null };
  await ensureFeedReady();

  const limit = Math.min(args.limit ?? 15, 30);
  const db = getDb();
  const isOwner = args.viewerId === args.authorId;

  const statuses = args.includeHidden && isOwner
    ? (["published", "hidden"] as const)
    : (["published"] as const);

  let cursorDate: Date | null = null;
  let cursorId: string | null = null;
  if (args.cursor) {
    try {
      const parsed = JSON.parse(
        Buffer.from(args.cursor, "base64url").toString("utf8"),
      ) as { t: string; id: string };
      cursorDate = new Date(parsed.t);
      cursorId = parsed.id;
    } catch {
      cursorDate = null;
    }
  }

  const conditions = [
    eq(communityPosts.authorId, args.authorId),
    inArray(communityPosts.status, [...statuses]),
  ];

  if (args.utilityTag && isUtilityTag(args.utilityTag)) {
    conditions.push(eq(communityPosts.utilityTag, args.utilityTag));
  }

  if (args.q?.trim()) {
    conditions.push(ilike(communityPosts.body, `%${args.q.trim()}%`));
  }

  if (cursorDate && cursorId) {
    conditions.push(
      or(
        lt(communityPosts.publishedAt, cursorDate),
        and(
          eq(communityPosts.publishedAt, cursorDate),
          lt(communityPosts.id, cursorId),
        ),
      )!,
    );
  }

  const rows = await db
    .select()
    .from(communityPosts)
    .where(and(...conditions))
    .orderBy(desc(communityPosts.publishedAt), desc(communityPosts.id))
    .limit(limit + 1);

  const slice = rows.slice(0, limit);
  const authors = await getAuthorsMap([args.authorId]);
  const author = authors.get(args.authorId);
  if (!author) return { posts: [], nextCursor: null };

  const postIds = slice.map((r) => r.id);
  let likedSet = new Set<string>();
  if (args.viewerId && postIds.length) {
    const likes = await db
      .select({ targetId: communityLikes.targetId })
      .from(communityLikes)
      .where(
        and(
          eq(communityLikes.userId, args.viewerId),
          eq(communityLikes.targetType, "post"),
          inArray(communityLikes.targetId, postIds),
        ),
      );
    likedSet = new Set(likes.map((l) => l.targetId));
  }

  const posts: FeedPostView[] = [];
  for (const r of slice) {
    const media = await getPostMediaViews(r.id, r.mediaIds, args.viewerId);
    posts.push(rowToFeedPost(r, author, media, likedSet.has(r.id)));
  }

  let nextCursor: string | null = null;
  if (rows.length > limit) {
    const last = slice[slice.length - 1];
    if (last?.publishedAt) {
      nextCursor = Buffer.from(
        JSON.stringify({
          t: last.publishedAt.toISOString(),
          id: last.id,
        }),
        "utf8",
      ).toString("base64url");
    }
  }

  return {
    posts: await hydrateReposts(posts, args.viewerId),
    nextCursor,
  };
}

export async function togglePostLike(args: {
  userId: string;
  postId: string;
  mcbAmount?: number;
}): Promise<
  | {
      ok: true;
      liked: boolean;
      likeCount: number;
      mcbSpent: number;
      tipMcbTotal?: number;
    }
  | { ok: false; error: string }
> {
  await ensureFeedReady();
  const db = getDb();
  const [post] = await db
    .select()
    .from(communityPosts)
    .where(
      and(
        eq(communityPosts.id, args.postId),
        eq(communityPosts.status, "published"),
      ),
    )
    .limit(1);

  if (!post) return { ok: false, error: "not_found" };
  if (!(await assertNotBlocked(args.userId, post.authorId))) {
    return { ok: false, error: "blocked" };
  }

  const [existing] = await db
    .select({ id: communityLikes.id })
    .from(communityLikes)
    .where(
      and(
        eq(communityLikes.userId, args.userId),
        eq(communityLikes.targetType, "post"),
        eq(communityLikes.targetId, args.postId),
      ),
    )
    .limit(1);

  if (existing) {
    await db.delete(communityLikes).where(eq(communityLikes.id, existing.id));
    await db
      .update(communityPosts)
      .set({
        likeCount: sql`greatest(0, ${communityPosts.likeCount} - 1)`,
      })
      .where(eq(communityPosts.id, args.postId));
    const [u] = await db
      .select({ likeCount: communityPosts.likeCount })
      .from(communityPosts)
      .where(eq(communityPosts.id, args.postId))
      .limit(1);
    return { ok: true, liked: false, likeCount: u?.likeCount ?? 0, mcbSpent: 0 };
  }

  const mcbAmount = args.mcbAmount ?? COMMUNITY_ENGAGEMENT_MCB_DEFAULT;
  if (!isCommunityEngagementMcbAmount(mcbAmount)) {
    return { ok: false, error: "engagement_invalid_mcb_amount" };
  }

  const paid = await payPostEngagementMcb({
    payerId: args.userId,
    recipientId: post.authorId,
    postId: args.postId,
    amountMcb: mcbAmount,
    kind: "like",
  });
  if (!paid.ok) {
    return { ok: false, error: paid.code };
  }

  const [like] = await db
    .insert(communityLikes)
    .values({
      userId: args.userId,
      targetType: "post",
      targetId: args.postId,
    })
    .onConflictDoNothing()
    .returning({ id: communityLikes.id });

  if (!like) {
    return { ok: false, error: "like_failed" };
  }

  await db
    .update(communityPosts)
    .set({ likeCount: sql`${communityPosts.likeCount} + 1` })
    .where(eq(communityPosts.id, args.postId));

  void notifyCommunityLike({
    postAuthorId: post.authorId,
    likerId: args.userId,
    postId: args.postId,
  });

  const [u] = await db
    .select({ likeCount: communityPosts.likeCount })
    .from(communityPosts)
    .where(eq(communityPosts.id, args.postId))
    .limit(1);

  return {
    ok: true,
    liked: true,
    likeCount: u?.likeCount ?? 1,
    mcbSpent: paid.amountMcb,
    tipMcbTotal: paid.tipMcbTotal,
  };
}

export type CommentView = {
  id: string;
  body: string;
  likeCount: number;
  likedByMe: boolean;
  createdAt: string;
  parentId: string | null;
  depth: number;
  author: CommunityAuthorView;
  replies: CommentView[];
};

function buildCommentTree(
  flat: Omit<CommentView, "replies" | "depth">[],
): CommentView[] {
  const byId = new Map<string, CommentView>();
  const roots: CommentView[] = [];

  for (const c of flat) {
    byId.set(c.id, { ...c, depth: 0, replies: [] });
  }

  for (const c of byId.values()) {
    if (c.parentId && byId.has(c.parentId)) {
      const parent = byId.get(c.parentId)!;
      if (parent.depth < 2) {
        c.depth = parent.depth + 1;
        parent.replies.push(c);
      } else {
        roots.push(c);
      }
    } else {
      roots.push(c);
    }
  }

  const sortRec = (list: CommentView[]) => {
    list.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    for (const n of list) sortRec(n.replies);
  };
  sortRec(roots);
  return roots;
}

export async function getFeedPostById(args: {
  postId: string;
  viewerId: string | null;
}): Promise<FeedPostView | null> {
  if (!communityEnabled()) return null;
  await ensureFeedReady();
  const db = getDb();
  const [row] = await db
    .select()
    .from(communityPosts)
    .where(
      and(
        eq(communityPosts.id, args.postId),
        inArray(communityPosts.status, ["published", "hidden"]),
      ),
    )
    .limit(1);
  if (!row) return null;
  if (row.status === "hidden" && row.authorId !== args.viewerId) return null;

  const blocked = args.viewerId
    ? await blockedUserIds(args.viewerId)
    : new Set<string>();
  if (blocked.has(row.authorId)) return null;

  const authors = await getAuthorsMap([row.authorId]);
  const author = authors.get(row.authorId);
  if (!author) return null;

  let likedByMe = false;
  if (args.viewerId) {
    const [like] = await db
      .select({ id: communityLikes.id })
      .from(communityLikes)
      .where(
        and(
          eq(communityLikes.userId, args.viewerId),
          eq(communityLikes.targetType, "post"),
          eq(communityLikes.targetId, row.id),
        ),
      )
      .limit(1);
    likedByMe = !!like;
  }

  if (row.status === "hidden" && row.authorId !== args.viewerId) {
    return null;
  }

  const media = await getPostMediaViews(row.id, row.mediaIds, args.viewerId);
  const [hydrated] = await hydrateReposts(
    [rowToFeedPost(row, author, media, likedByMe)],
    args.viewerId,
  );
  return hydrated ?? null;
}

export async function listPostComments(
  postId: string,
  viewerId: string | null = null,
  limit = 60,
): Promise<CommentView[]> {
  const db = getDb();
  const rows = await db
    .select()
    .from(communityComments)
    .where(
      and(
        eq(communityComments.postId, postId),
        isNull(communityComments.mediaId),
      ),
    )
    .orderBy(communityComments.createdAt)
    .limit(Math.min(limit, 120));

  const authors = await getAuthorsMap(rows.map((r) => r.authorId));

  let likedSet = new Set<string>();
  if (viewerId && rows.length) {
    const likes = await db
      .select({ targetId: communityLikes.targetId })
      .from(communityLikes)
      .where(
        and(
          eq(communityLikes.userId, viewerId),
          eq(communityLikes.targetType, "comment"),
          inArray(
            communityLikes.targetId,
            rows.map((r) => r.id),
          ),
        ),
      );
    likedSet = new Set(likes.map((l) => l.targetId));
  }

  const flat = rows
    .map((r) => {
      const author = authors.get(r.authorId);
      if (!author) return null;
      return {
        id: r.id,
        body: r.body,
        likeCount: r.likeCount,
        likedByMe: likedSet.has(r.id),
        createdAt: r.createdAt.toISOString(),
        parentId: r.parentId,
        author,
      };
    })
    .filter((x): x is Omit<CommentView, "replies" | "depth"> => x !== null);

  return buildCommentTree(flat);
}

export async function toggleCommentLike(args: {
  userId: string;
  commentId: string;
  mcbAmount?: number;
}): Promise<
  | {
      ok: true;
      liked: boolean;
      likeCount: number;
      mcbSpent?: number;
      tipMcbTotal?: number;
    }
  | { ok: false; error: string }
> {
  const db = getDb();
  const [comment] = await db
    .select()
    .from(communityComments)
    .where(eq(communityComments.id, args.commentId))
    .limit(1);
  if (!comment) return { ok: false, error: "not_found" };
  if (!(await assertNotBlocked(args.userId, comment.authorId))) {
    return { ok: false, error: "blocked" };
  }

  const [existing] = await db
    .select({ id: communityLikes.id })
    .from(communityLikes)
    .where(
      and(
        eq(communityLikes.userId, args.userId),
        eq(communityLikes.targetType, "comment"),
        eq(communityLikes.targetId, args.commentId),
      ),
    )
    .limit(1);

  if (existing) {
    await db.delete(communityLikes).where(eq(communityLikes.id, existing.id));
    await db
      .update(communityComments)
      .set({
        likeCount: sql`greatest(0, ${communityComments.likeCount} - 1)`,
      })
      .where(eq(communityComments.id, args.commentId));
    const [u] = await db
      .select({ likeCount: communityComments.likeCount })
      .from(communityComments)
      .where(eq(communityComments.id, args.commentId))
      .limit(1);
    return { ok: true, liked: false, likeCount: u?.likeCount ?? 0 };
  }

  const mcbAmount = args.mcbAmount ?? COMMUNITY_ENGAGEMENT_MCB_DEFAULT;
  if (!isCommunityEngagementMcbAmount(mcbAmount)) {
    return { ok: false, error: "engagement_invalid_mcb_amount" };
  }

  const paid = await payCommentEngagementMcb({
    payerId: args.userId,
    recipientId: comment.authorId,
    postId: comment.postId,
    commentId: args.commentId,
    amountMcb: mcbAmount,
    kind: "comment_like",
  });
  if (!paid.ok) {
    return { ok: false, error: paid.code };
  }

  await db.insert(communityLikes).values({
    userId: args.userId,
    targetType: "comment",
    targetId: args.commentId,
  });

  await db
    .update(communityComments)
    .set({ likeCount: sql`${communityComments.likeCount} + 1` })
    .where(eq(communityComments.id, args.commentId));

  const [u] = await db
    .select({ likeCount: communityComments.likeCount })
    .from(communityComments)
    .where(eq(communityComments.id, args.commentId))
    .limit(1);

  return {
    ok: true,
    liked: true,
    likeCount: u?.likeCount ?? 1,
    mcbSpent: paid.amountMcb,
    tipMcbTotal: paid.tipMcbTotal,
  };
}

export async function addPostComment(args: {
  userId: string;
  postId: string;
  body: string;
  parentId?: string | null;
  mcbAmount?: number;
}): Promise<
  | { ok: true; comment: CommentView; mcbSpent: number; tipMcbTotal?: number }
  | { ok: false; error: string }
> {
  await ensureFeedReady();
  const body = args.body.trim();
  if (body.length < 2 || body.length > 1200) {
    return { ok: false, error: "community_comment_length" };
  }

  const db = getDb();
  const [post] = await db
    .select()
    .from(communityPosts)
    .where(
      and(
        eq(communityPosts.id, args.postId),
        eq(communityPosts.status, "published"),
      ),
    )
    .limit(1);

  if (!post) return { ok: false, error: "not_found" };
  if (!(await assertNotBlocked(args.userId, post.authorId))) {
    return { ok: false, error: "blocked" };
  }

  const moderation = await moderateCommunityText(body);
  if (!moderation.allowed) {
    return { ok: false, error: "community_content_blocked" };
  }

  const mcbAmount = args.mcbAmount ?? COMMUNITY_ENGAGEMENT_MCB_DEFAULT;
  if (!isCommunityEngagementMcbAmount(mcbAmount)) {
    return { ok: false, error: "engagement_invalid_mcb_amount" };
  }

  const paid = await payPostEngagementMcb({
    payerId: args.userId,
    recipientId: post.authorId,
    postId: args.postId,
    amountMcb: mcbAmount,
    kind: "comment",
  });
  if (!paid.ok) {
    return { ok: false, error: paid.code };
  }

  await ensureCommunityProfile(args.userId);

  let parentId: string | null = args.parentId ?? null;
  if (parentId) {
    const [parent] = await db
      .select({
        id: communityComments.id,
        parentId: communityComments.parentId,
      })
      .from(communityComments)
      .where(
        and(
          eq(communityComments.id, parentId),
          eq(communityComments.postId, args.postId),
        ),
      )
      .limit(1);
    if (!parent) return { ok: false, error: "parent_not_found" };
    if (parent.parentId) {
      const [grand] = await db
        .select({ parentId: communityComments.parentId })
        .from(communityComments)
        .where(eq(communityComments.id, parent.parentId))
        .limit(1);
      if (grand?.parentId) parentId = parent.id;
    }
  }

  const [row] = await db
    .insert(communityComments)
    .values({
      postId: args.postId,
      authorId: args.userId,
      body,
      parentId,
    })
    .returning();

  if (!row) return { ok: false, error: "comment_failed" };

  if (moderation.reviewQueue) {
    await reportCommunityContent({
      reporterId: args.userId,
      targetType: "comment",
      targetId: row.id,
      reason: "ai_review",
      details: `score=${moderation.score.toFixed(2)} categories=${moderation.categories.join(",")}`,
    });
  }

  await db
    .update(communityPosts)
    .set({ commentCount: sql`${communityPosts.commentCount} + 1` })
    .where(eq(communityPosts.id, args.postId));

  void notifyCommunityComment({
    postAuthorId: post.authorId,
    commenterId: args.userId,
    postId: args.postId,
    commentId: row.id,
    preview: body,
  });

  const author = await ensureCommunityProfile(args.userId);

  return {
    ok: true,
    mcbSpent: paid.amountMcb,
    tipMcbTotal: paid.tipMcbTotal,
    comment: {
      id: row.id,
      body: row.body,
      likeCount: 0,
      likedByMe: false,
      createdAt: row.createdAt.toISOString(),
      parentId: row.parentId,
      depth: parentId ? 1 : 0,
      author,
      replies: [],
    },
  };
}

export async function getPublicPostForShare(
  postId: string,
  preferredMediaId?: string | null,
): Promise<PublicPostShareView | null> {
  if (!communityEnabled()) return null;
  await ensureFeedReady();

  const db = getDb();
  const [row] = await db
    .select()
    .from(communityPosts)
    .where(
      and(
        eq(communityPosts.id, postId),
        eq(communityPosts.status, "published"),
      ),
    )
    .limit(1);
  if (!row) return null;

  const authors = await getAuthorsMap([row.authorId]);
  const author = authors.get(row.authorId);
  if (!author) return null;

  const media = await getPostMediaViews(postId, row.mediaIds, null);
  const preferred =
    preferredMediaId
      ? media.find((m) => m.id === preferredMediaId) ?? null
      : null;
  const first = preferred ?? media[0] ?? null;
  const formationMeta = resolveFormationMeta(row);
  const appReturnPath =
    preferredMediaId && preferred
      ? `/app/community/post/${row.id}/media/${preferredMediaId}`
      : formationMeta?.joinPath?.startsWith("/app/")
        ? formationMeta.joinPath
        : `/app/community/post/${row.id}`;
  const mediaKind =
    first?.fileType === "video"
      ? ("video" as const)
      : first
        ? ("image" as const)
        : null;
  return {
    id: row.id,
    body: row.body,
    authorHandle: author.handle,
    authorDisplayName: author.displayName,
    authorAvatarUrl: author.avatarUrl ?? null,
    imageUrl: first?.url ?? null,
    mediaKind,
    likeCount: row.likeCount ?? 0,
    commentCount: row.commentCount ?? 0,
    viewCount: row.viewCount ?? 0,
    publishedAt: (row.publishedAt ?? row.createdAt).toISOString(),
    appReturnPath,
  };
}

export async function recordPostShare(args: {
  userId: string;
  postId: string;
}): Promise<{ ok: boolean; bpGranted: number; shareCount: number }> {
  await ensureFeedReady();
  const db = getDb();
  const [post] = await db
    .select()
    .from(communityPosts)
    .where(eq(communityPosts.id, args.postId))
    .limit(1);

  if (!post) return { ok: false, bpGranted: 0, shareCount: 0 };

  await db
    .update(communityPosts)
    .set({ shareCount: sql`${communityPosts.shareCount} + 1` })
    .where(eq(communityPosts.id, args.postId));

  const bp = await grantCommunityShare({
    userId: args.userId,
    postId: args.postId,
  });

  const [u] = await db
    .select({ shareCount: communityPosts.shareCount })
    .from(communityPosts)
    .where(eq(communityPosts.id, args.postId))
    .limit(1);

  return {
    ok: true,
    bpGranted: bp.points,
    shareCount: u?.shareCount ?? post.shareCount + 1,
  };
}

/**
 * Internal reshare (X repost / LinkedIn share to feed).
 * BP once per user×original forever - unrepost does not refund; re-repost does not re-grant.
 */
export async function createPostRepost(args: {
  userId: string;
  postId: string;
  quote?: string | null;
}): Promise<
  | {
      ok: true;
      post: FeedPostView;
      bpGranted: number;
      shareCount: number;
      already: boolean;
    }
  | { ok: false; error: string }
> {
  if (!communityEnabled()) return { ok: false, error: "community_disabled" };
  await ensureFeedReady();
  const db = getDb();

  const [source] = await db
    .select()
    .from(communityPosts)
    .where(
      and(
        eq(communityPosts.id, args.postId),
        eq(communityPosts.status, "published"),
      ),
    )
    .limit(1);
  if (!source) return { ok: false, error: "not_found" };

  const rootId = parseRepostOfId(source.meta) ?? source.id;
  const [root] =
    rootId === source.id
      ? [source]
      : await db
          .select()
          .from(communityPosts)
          .where(
            and(
              eq(communityPosts.id, rootId),
              eq(communityPosts.status, "published"),
            ),
          )
          .limit(1);
  if (!root) return { ok: false, error: "not_found" };

  const [existing] = await db
    .select()
    .from(communityPosts)
    .where(
      and(
        eq(communityPosts.authorId, args.userId),
        eq(communityPosts.status, "published"),
        sql`${communityPosts.meta}->>'repostOf' = ${root.id}`,
      ),
    )
    .limit(1);

  if (existing) {
    const authors = await getAuthorsMap([existing.authorId]);
    const author = authors.get(existing.authorId);
    if (!author) return { ok: false, error: "not_found" };
    const media = await getPostMediaViews(
      existing.id,
      existing.mediaIds,
      args.userId,
    );
    const [hydrated] = await hydrateReposts(
      [rowToFeedPost(existing, author, media, false)],
      args.userId,
    );
    return {
      ok: true,
      post: hydrated!,
      bpGranted: 0,
      shareCount: root.shareCount,
      already: true,
    };
  }

  const quote = (args.quote ?? "").trim().slice(0, 280);
  if (quote.length > 0) {
    const moderation = await moderateCommunityText(quote);
    if (!moderation.allowed) {
      return { ok: false, error: "community_content_blocked" };
    }
  }

  await ensureCommunityProfile(args.userId);
  const now = new Date();
  const [row] = await db
    .insert(communityPosts)
    .values({
      authorId: args.userId,
      body: quote.length > 0 ? quote : " ",
      postType: "text",
      contentKind: "news",
      utilityTag: root.utilityTag ?? "create",
      status: "published",
      mediaIds: null,
      meta: { repostOf: root.id, isRepost: true },
      publishedAt: now,
      createdAt: now,
      updatedAt: now,
    })
    .returning();

  if (!row) return { ok: false, error: "create_failed" };

  await db
    .update(communityPosts)
    .set({ shareCount: sql`${communityPosts.shareCount} + 1` })
    .where(eq(communityPosts.id, root.id));

  const bp = await grantCommunityRepost({
    userId: args.userId,
    postId: root.id,
  });

  const [shareRow] = await db
    .select({ shareCount: communityPosts.shareCount })
    .from(communityPosts)
    .where(eq(communityPosts.id, root.id))
    .limit(1);

  const authors = await getAuthorsMap([row.authorId]);
  const author = authors.get(row.authorId);
  if (!author) return { ok: false, error: "create_failed" };
  const [hydrated] = await hydrateReposts(
    [rowToFeedPost(row, author, [], false)],
    args.userId,
  );

  return {
    ok: true,
    post: hydrated!,
    bpGranted: bp.points,
    shareCount: shareRow?.shareCount ?? root.shareCount + 1,
    already: false,
  };
}

export async function removePostRepost(args: {
  userId: string;
  postId: string;
}): Promise<{ ok: true; shareCount: number } | { ok: false; error: string }> {
  await ensureFeedReady();
  const db = getDb();
  const rootId = args.postId;

  const [existing] = await db
    .select()
    .from(communityPosts)
    .where(
      and(
        eq(communityPosts.authorId, args.userId),
        eq(communityPosts.status, "published"),
        sql`${communityPosts.meta}->>'repostOf' = ${rootId}`,
      ),
    )
    .limit(1);

  if (!existing) return { ok: false, error: "not_found" };

  await db
    .update(communityPosts)
    .set({ status: "deleted", updatedAt: new Date() })
    .where(eq(communityPosts.id, existing.id));

  await db
    .update(communityPosts)
    .set({
      shareCount: sql`GREATEST(${communityPosts.shareCount} - 1, 0)`,
    })
    .where(eq(communityPosts.id, rootId));

  const [u] = await db
    .select({ shareCount: communityPosts.shareCount })
    .from(communityPosts)
    .where(eq(communityPosts.id, rootId))
    .limit(1);

  return { ok: true, shareCount: u?.shareCount ?? 0 };
}

export async function reportCommunityContent(args: {
  reporterId: string;
  targetType: string;
  targetId: string;
  reason: string;
  details?: string;
}): Promise<{ ok: boolean }> {
  const db = getDb();
  await db.insert(communityReports).values({
    reporterId: args.reporterId,
    targetType: args.targetType,
    targetId: args.targetId,
    reason: args.reason.slice(0, 32),
    details: args.details?.slice(0, 500) ?? null,
  });
  return { ok: true };
}
