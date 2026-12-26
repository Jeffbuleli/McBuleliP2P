import { NextResponse } from "next/server";
import {
  attachMcbLedgerWithdrawStatuses,
  countMcbUtilityLedger,
  listMcbUtilityLedger,
  userUsesMcbUtilityLedger,
} from "@/lib/mcb-utility-service";
import {
  countRewardPointLedger,
  listRewardPointLedger,
} from "@/lib/reward-points-service";
import { getSessionUserId } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(req.url);
  const limit = Math.min(Math.max(Number(url.searchParams.get("limit") ?? 10), 1), 50);
  const offset = Math.max(Number(url.searchParams.get("offset") ?? 0), 0);

  const useMcb = await userUsesMcbUtilityLedger(userId);
  if (useMcb) {
    const rows = await listMcbUtilityLedger(userId, limit, offset);
    const total = await countMcbUtilityLedger(userId);
    const withStatus = await attachMcbLedgerWithdrawStatuses(rows);
    const ledger = withStatus.map((r) => ({
      id: r.id,
      amount: r.amountMcb,
      grantType: r.grantType,
      note: r.note,
      mcbWithdrawStatus: r.mcbWithdrawStatus ?? null,
      createdAt: r.createdAt,
    }));
    return NextResponse.json({ ledger, total, limit, offset, displayMode: "mcb" });
  }

  const [ledger, total] = await Promise.all([
    listRewardPointLedger(userId, limit, offset),
    countRewardPointLedger(userId),
  ]);

  return NextResponse.json({ ledger, total, limit, offset, displayMode: "bp" });
}
