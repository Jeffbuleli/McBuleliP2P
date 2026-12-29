"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CommunityAvatar } from "@/components/community/community-avatar";
import { CommunityMentionInput } from "@/components/community/community-mention-input";
import { CommunityTranslatableText } from "@/components/community/community-translatable-text";
import { CommunityEngagementMcbPicker } from "@/components/community/community-engagement-mcb-picker";
import { IconLike, IconReply, IconSend } from "@/components/community/community-icons";
import {
  COMMUNITY_ENGAGEMENT_MCB_DEFAULT,
  type CommunityEngagementMcbAmount,
} from "@/lib/community/engagement-mcb-config";
import {
  COMMUNITY_AVATAR_RING,
  COMMUNITY_COMMENT_REPLY,
  COMMUNITY_COMMENT_ROOT,
  COMMUNITY_COMPOSER_SHELL,
} from "@/lib/community/community-ui";
import { formatRelativeTime } from "@/lib/community/relative-time";
import type { CommentView } from "@/lib/community/feed-service";

function commentErrorMessage(code: string | undefined, fr: boolean): string {
  switch (code) {
    case "community_comment_length":
      return fr ? "Min. 2 caractères" : "Min. 2 characters";
    case "community_content_blocked":
    case "blocked":
      return fr ? "Contenu refusé" : "Content blocked";
    case "Unauthorized":
    case "unauthorized":
      return fr ? "Connectez-vous" : "Sign in";
    case "parent_not_found":
      return fr ? "Parent introuvable" : "Parent missing";
    case "engagement_insufficient_mcb":
      return fr ? "McB insuffisants" : "Not enough McB";
    case "engagement_invalid_mcb_amount":
      return fr ? "Choisissez 1, 10, 20 ou 50 McB" : "Pick 1, 10, 20, or 50 McB";
    default:
      return fr ? "Échec" : "Failed";
  }
}

function countTree(list: CommentView[]): number {
  return list.reduce((n, c) => n + 1 + countTree(c.replies ?? []), 0);
}

function updateCommentTree(
  list: CommentView[],
  id: string,
  patch: Partial<CommentView>,
): CommentView[] {
  return list.map((c) => {
    if (c.id === id) return { ...c, ...patch };
    if (c.replies.length) {
      return { ...c, replies: updateCommentTree(c.replies, id, patch) };
    }
    return c;
  });
}

function CommentAvatar({
  author,
  small = false,
}: {
  author: CommentView["author"];
  small?: boolean;
}) {
  const size = small ? "h-7 w-7 text-[9px]" : "h-9 w-9 text-[11px]";
  return (
    <Link
      href={`/app/community/u/${author.handle}`}
      className={`flex ${size} shrink-0 items-center justify-center overflow-hidden rounded-full ${COMMUNITY_AVATAR_RING}`}
    >
      <CommunityAvatar
        label={author.displayName}
        avatarUrl={author.avatarUrl}
        sizeClass={size}
        textClass={small ? "text-[9px]" : "text-[11px]"}
      />
    </Link>
  );
}

function CommentNode({
  comment,
  fr,
  depth,
  onReply,
  onLike,
  replyToId,
  replyText,
  setReplyText,
  onSubmitReply,
  busy,
}: {
  comment: CommentView;
  fr: boolean;
  depth: number;
  onReply: (id: string) => void;
  onLike: (id: string) => void;
  replyToId: string | null;
  replyText: string;
  setReplyText: (v: string) => void;
  onSubmitReply: () => void;
  busy: boolean;
}) {
  const isReply = depth > 0;
  const bubbleClass = isReply ? COMMUNITY_COMMENT_REPLY : COMMUNITY_COMMENT_ROOT;

  return (
    <li className={`relative ${depth > 0 ? "mt-3" : "mt-4"}`}>
      {depth > 0 ? (
        <span
          className="absolute -left-4 top-0 h-full w-0.5 rounded-full bg-gradient-to-b from-[#b8d4c4] to-transparent"
          aria-hidden
        />
      ) : null}
      <div className={`flex gap-2.5 ${depth > 0 ? "ml-5" : ""}`}>
        <CommentAvatar author={comment.author} small={isReply} />
        <div className="min-w-0 flex-1">
          <div className={`inline-block max-w-full ${bubbleClass}`}>
            <p className="text-[13px] leading-[1.55] text-[#0c0a09]">
              <Link
                href={`/app/community/u/${comment.author.handle}`}
                className="font-bold text-[#305f33] hover:underline"
              >
                {comment.author.displayName}
              </Link>
            </p>
            <div className="mt-0.5 text-[13px] leading-[1.55] text-[#292524]">
              <CommunityTranslatableText
                text={comment.body}
                fr={fr}
                withMentions
              />
            </div>
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-2 px-1 text-[11px] font-semibold text-[#78716c]">
            <span>{formatRelativeTime(comment.createdAt, fr)}</span>
            <button
              type="button"
              aria-label={fr ? "J'aime" : "Like"}
              className={`inline-flex items-center gap-1 rounded-full px-2 py-1 transition active:scale-95 ${
                comment.likedByMe
                  ? "bg-[#eaf5ee] text-[#305f33]"
                  : "hover:bg-[#f0f2f5]"
              }`}
              onClick={() => onLike(comment.id)}
            >
              <IconLike size={14} filled={comment.likedByMe} />
              {comment.likeCount > 0 ? comment.likeCount : null}
            </button>
            {depth < 2 ? (
              <button
                type="button"
                aria-label={fr ? "Répondre" : "Reply"}
                className="inline-flex items-center gap-1 rounded-full px-2 py-1 hover:bg-[#f0f2f5] active:scale-95"
                onClick={() => onReply(comment.id)}
              >
                <IconReply size={14} />
                {fr ? "Répondre" : "Reply"}
              </button>
            ) : null}
          </div>

          {replyToId === comment.id ? (
            <div className={`mt-3 ${COMMUNITY_COMPOSER_SHELL}`}>
              <CommunityMentionInput
                value={replyText}
                onChange={setReplyText}
                disabled={busy}
                placeholder={fr ? "Votre réponse… (@pseudo)" : "Your reply… (@handle)"}
                className="min-h-[40px] w-full border-0 bg-transparent px-1 text-sm outline-none"
                onSubmit={onSubmitReply}
              />
              <button
                type="button"
                disabled={busy || replyText.trim().length < 2}
                onClick={onSubmitReply}
                aria-label={fr ? "Envoyer" : "Send"}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#305f33] to-[#3d8f5a] text-white shadow-md disabled:opacity-50"
              >
                <IconSend size={18} />
              </button>
            </div>
          ) : null}

          {comment.replies.length > 0 ? (
            <ul>
              {comment.replies.map((r) => (
                <CommentNode
                  key={r.id}
                  comment={r}
                  fr={fr}
                  depth={depth + 1}
                  onReply={onReply}
                  onLike={onLike}
                  replyToId={replyToId}
                  replyText={replyText}
                  setReplyText={setReplyText}
                  onSubmitReply={onSubmitReply}
                  busy={busy}
                />
              ))}
            </ul>
          ) : null}
        </div>
      </div>
    </li>
  );
}

export function CommunityCommentThread({
  postId,
  fr,
  initialComments,
  loading = false,
  onCountChange,
  onTipMcbTotalChange,
}: {
  postId: string;
  fr: boolean;
  initialComments: CommentView[];
  loading?: boolean;
  onCountChange: (delta: number) => void;
  onTipMcbTotalChange?: (tipMcbTotal: number) => void;
}) {
  const [comments, setComments] = useState(initialComments);
  const [text, setText] = useState("");
  const [replyToId, setReplyToId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mcbAmount, setMcbAmount] = useState<CommunityEngagementMcbAmount>(
    COMMUNITY_ENGAGEMENT_MCB_DEFAULT,
  );
  const [commentLikeMcbAmount, setCommentLikeMcbAmount] =
    useState<CommunityEngagementMcbAmount>(COMMUNITY_ENGAGEMENT_MCB_DEFAULT);
  const [mcbBalance, setMcbBalance] = useState<number | null>(null);

  useEffect(() => {
    if (!loading) setComments(initialComments);
  }, [initialComments, loading]);

  useEffect(() => {
    fetch("/api/rewards/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { displayMcb?: boolean; mcbSummary?: { balance?: number } } | null) => {
        if (d?.displayMcb && d.mcbSummary?.balance != null) {
          setMcbBalance(Number(d.mcbSummary.balance));
        }
      })
      .catch(() => {});
  }, []);

  const reload = async () => {
    const res = await fetch(`/api/community/feed/${postId}/comments`);
    const rj = await res.json();
    setComments(rj.comments ?? []);
  };

  const submit = async (body: string, parentId?: string | null) => {
    const trimmed = body.trim();
    if (trimmed.length < 2) {
      setError(commentErrorMessage("community_comment_length", fr));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/community/feed/${postId}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          body: trimmed,
          parentId: parentId ?? null,
          mcbAmount,
        }),
      });
      const j = (await res.json().catch(() => ({}))) as {
        error?: string;
        mcbSpent?: number;
        tipMcbTotal?: number;
      };
      if (!res.ok) {
        setError(
          commentErrorMessage(
            j.error ?? (res.status === 401 ? "Unauthorized" : undefined),
            fr,
          ),
        );
        return;
      }
      await reload();
      onCountChange(1);
      if (typeof j.tipMcbTotal === "number") onTipMcbTotalChange?.(j.tipMcbTotal);
      if ((j.mcbSpent ?? 0) > 0) {
        setMcbBalance((b) =>
          b == null ? b : Math.max(0, b - (j.mcbSpent ?? 0)),
        );
      }
      setText("");
      setReplyText("");
      setReplyToId(null);
    } finally {
      setBusy(false);
    }
  };

  const findComment = (
    list: CommentView[],
    id: string,
  ): CommentView | null => {
    for (const c of list) {
      if (c.id === id) return c;
      const hit = findComment(c.replies ?? [], id);
      if (hit) return hit;
    }
    return null;
  };

  const likeComment = async (commentId: string) => {
    const target = findComment(comments, commentId);
    if (target?.likedByMe) {
      const res = await fetch(`/api/community/comments/${commentId}/like`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const j = await res.json();
      if (res.ok) {
        setComments((list) =>
          updateCommentTree(list, commentId, {
            likedByMe: j.liked,
            likeCount: j.likeCount,
          }),
        );
      }
      return;
    }
    const res = await fetch(`/api/community/comments/${commentId}/like`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mcbAmount: commentLikeMcbAmount }),
    });
    const j = (await res.json()) as {
      liked?: boolean;
      likeCount?: number;
      error?: string;
      mcbSpent?: number;
      tipMcbTotal?: number;
    };
    if (!res.ok) {
      setError(commentErrorMessage(j.error, fr));
      return;
    }
    setComments((list) =>
      updateCommentTree(list, commentId, {
        likedByMe: j.liked,
        likeCount: j.likeCount,
      }),
    );
    if (typeof j.tipMcbTotal === "number") onTipMcbTotalChange?.(j.tipMcbTotal);
    if ((j.mcbSpent ?? 0) > 0) {
      setMcbBalance((b) =>
        b == null ? b : Math.max(0, b - (j.mcbSpent ?? 0)),
      );
    }
  };

  const totalComments = countTree(comments);

  return (
    <div className="border-t border-[#dce8e0] bg-[#f8fbf9] px-3 py-3">
      <p className="mb-2 px-1 text-xs font-bold text-[#0c0a09]">
        {fr ? "Commentaires" : "Comments"}
        {totalComments > 0 ? (
          <span className="ml-1 font-semibold text-[#78716c]">
            {totalComments}
          </span>
        ) : null}
      </p>

      {loading ? (
        <p className="py-3 text-center text-xs text-[#a8a29e]">…</p>
      ) : comments.length === 0 ? (
        <p className="mb-3 py-4 text-center text-xs text-[#78716c]">
          {fr ? "Aucun commentaire" : "No comments"}
        </p>
      ) : (
        <ul className="mb-3 max-h-96 overflow-y-auto pr-1">
          {comments.map((c) => (
            <CommentNode
              key={c.id}
              comment={c}
              fr={fr}
              depth={0}
              onReply={setReplyToId}
              onLike={(id) => void likeComment(id)}
              replyToId={replyToId}
              replyText={replyText}
              setReplyText={setReplyText}
              onSubmitReply={() => void submit(replyText, replyToId)}
              busy={busy}
            />
          ))}
        </ul>
      )}
      {error ? (
        <p className="mb-2 text-center text-xs font-medium text-red-600">{error}</p>
      ) : null}
      <div className="mb-2 space-y-2 px-1">
        <CommunityEngagementMcbPicker
          fr={fr}
          balanceMcb={mcbBalance}
          disabled={busy}
          selectedAmount={mcbAmount}
          instantPick={false}
          label={fr ? "Commentaire → auteur du post" : "Comment → post author"}
          onSelect={(n) => setMcbAmount(n as CommunityEngagementMcbAmount)}
          onPick={(n) => setMcbAmount(n as CommunityEngagementMcbAmount)}
        />
        <CommunityEngagementMcbPicker
          fr={fr}
          balanceMcb={mcbBalance}
          disabled={busy}
          selectedAmount={commentLikeMcbAmount}
          instantPick={false}
          label={fr ? "Like commentaire → auteur" : "Comment like → author"}
          onSelect={(n) =>
            setCommentLikeMcbAmount(n as CommunityEngagementMcbAmount)
          }
          onPick={(n) =>
            setCommentLikeMcbAmount(n as CommunityEngagementMcbAmount)
          }
        />
      </div>
      <div className={COMMUNITY_COMPOSER_SHELL}>
        <CommunityMentionInput
          value={text}
          onChange={setText}
          disabled={busy}
          placeholder={fr ? "Commenter…" : "Comment…"}
          className="min-h-[44px] w-full border-0 bg-transparent px-1 text-sm outline-none"
          onSubmit={() => void submit(text)}
        />
        <button
          type="button"
          disabled={busy || text.trim().length < 2}
          onClick={() => void submit(text)}
          aria-label={fr ? "Envoyer" : "Send"}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#305f33] text-white disabled:opacity-40"
        >
          <IconSend size={18} />
        </button>
      </div>
    </div>
  );
}
