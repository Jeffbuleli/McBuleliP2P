import { NextResponse } from "next/server";
import { z } from "zod";
import { parseMcbUtilityAmount } from "@/lib/mcb-utility-config";
import {
  getMcbUtilityPendingWithdrawal,
  getMcbWithdrawPublicConfig,
  tryRequestMcbUtilityWithdraw,
} from "@/lib/mcb-utility-service";
import { getSessionUserId } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const [config, pending] = await Promise.all([
    Promise.resolve(getMcbWithdrawPublicConfig()),
    getMcbUtilityPendingWithdrawal(userId),
  ]);
  return NextResponse.json({ config, pending });
}

const postSchema = z.object({
  amountMcb: z.union([z.number(), z.string()]),
});

export async function POST(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const body = await req.json().catch(() => null);
  const parsed = postSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }
  const amountMcb = parseMcbUtilityAmount(parsed.data.amountMcb);
  if (amountMcb == null) {
    return NextResponse.json({ error: "invalid_amount" }, { status: 400 });
  }

  const result = await tryRequestMcbUtilityWithdraw({ userId, amountMcb });
  if (!result.ok) {
    const status =
      result.code === "mcb_withdraw_disabled" ? 503 : 400;
    return NextResponse.json({ error: result.code }, { status });
  }

  const pending = await getMcbUtilityPendingWithdrawal(userId);
  return NextResponse.json({
    withdrawalId: result.withdrawalId,
    balanceMcb: result.balance,
    pending,
  });
}