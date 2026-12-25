import { NextResponse } from "next/server";
import {
  listAdminMcbUtilityWithdrawals,
  MCB_UTILITY_WITHDRAW_STATUS,
  type McbUtilityWithdrawStatus,
} from "@/lib/mcb-utility-service";
import { StaffAuthError, requireSuperAdmin } from "@/lib/session-user";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    await requireSuperAdmin();
  } catch (e) {
    const msg = e instanceof StaffAuthError ? e.message : "Forbidden";
    return NextResponse.json({ message: msg }, { status: 403 });
  }

  const url = new URL(req.url);
  const statusParam = url.searchParams.get("status");
  const allowed = Object.values(MCB_UTILITY_WITHDRAW_STATUS) as string[];
  const status =
    statusParam && allowed.includes(statusParam)
      ? (statusParam as McbUtilityWithdrawStatus)
      : undefined;

  const withdrawals = await listAdminMcbUtilityWithdrawals({ status, limit: 100 });
  return NextResponse.json({ withdrawals });
}