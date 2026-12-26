import { NextResponse } from "next/server";
import { isMcbUtilityWithdrawAutoEnabled } from "@/lib/mcb-utility-config";
import { runMcbUtilityWithdrawWorker } from "@/lib/mcb-pi-stellar-sync";
import { walletCronSecret } from "@/lib/usdt-wallet-features";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(req: Request) {
  const secret = req.headers.get("x-cron-secret") ?? "";
  if (!walletCronSecret() || secret !== walletCronSecret()) {
    return NextResponse.json({ message: "Forbidden" }, { status: 403 });
  }
  if (!isMcbUtilityWithdrawAutoEnabled()) {
    return NextResponse.json({ ok: true, skipped: "mcb_utility_withdraw_auto_disabled" });
  }
  const out = await runMcbUtilityWithdrawWorker(5);
  return NextResponse.json({ ok: true, ...out });
}