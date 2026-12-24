import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { getDb, withdrawals } from "@/db";
import { isSuperAdminUserId } from "@/lib/bot-super-admin";
import { getSessionUserId } from "@/lib/session";
import { publicWalletFailureReason } from "@/lib/wallet-error-display";

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await ctx.params;
  const db = getDb();
  const [row] = await db
    .select()
    .from(withdrawals)
    .where(and(eq(withdrawals.id, id), eq(withdrawals.userId, userId)))
    .limit(1);

  if (!row) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const isSuper = await isSuperAdminUserId(userId);
  return NextResponse.json({
    withdrawal: {
      ...row,
      failureReason: publicWalletFailureReason(row.failureReason, isSuper),
      createdAt: row.createdAt.toISOString(),
      completedAt: row.completedAt?.toISOString() ?? null,
    },
  });
}
