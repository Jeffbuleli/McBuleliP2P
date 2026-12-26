import { NextResponse } from "next/server";
import { z } from "zod";
import { togglePostLike } from "@/lib/community/feed-service";
import { getSessionUserId } from "@/lib/session";

export const dynamic = "force-dynamic";

const bodyZ = z.object({
  mcbAmount: z.number().int().positive().optional(),
});

export async function POST(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const json = await req.json().catch(() => ({}));
  const parsed = bodyZ.safeParse(json);

  const { id } = await ctx.params;
  const result = await togglePostLike({
    userId,
    postId: id,
    mcbAmount: parsed.success ? parsed.data.mcbAmount : undefined,
  });
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  return NextResponse.json({
    liked: result.liked,
    likeCount: result.likeCount,
    mcbSpent: result.mcbSpent,
    tipMcbTotal: result.tipMcbTotal,
  });
}
