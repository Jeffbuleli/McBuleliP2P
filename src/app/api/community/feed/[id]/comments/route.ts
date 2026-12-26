import { NextResponse } from "next/server";
import { z } from "zod";
import { addPostComment, listPostComments } from "@/lib/community/feed-service";
import { getSessionUserId } from "@/lib/session";

export const dynamic = "force-dynamic";

const postZ = z.object({
  body: z.string().min(2).max(1200),
  parentId: z.string().uuid().optional().nullable(),
  mcbAmount: z.number().int().positive().optional(),
});

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const viewerId = await getSessionUserId();
  const { id } = await ctx.params;
  const comments = await listPostComments(id, viewerId);
  return NextResponse.json({ comments });
}

export async function POST(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await ctx.params;
  const json = await req.json().catch(() => null);
  const parsed = postZ.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }

  const result = await addPostComment({
    userId,
    postId: id,
    body: parsed.data.body,
    parentId: parsed.data.parentId,
    mcbAmount: parsed.data.mcbAmount,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  return NextResponse.json({
    comment: result.comment,
    mcbSpent: result.mcbSpent,
    tipMcbTotal: result.tipMcbTotal,
  });
}
