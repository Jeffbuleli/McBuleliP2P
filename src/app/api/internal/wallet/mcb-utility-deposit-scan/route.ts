import { NextResponse } from "next/server";
import { isMcbUtilityDepositAutoEnabled } from "@/lib/mcb-utility-config";
import { runMcbUtilityDepositScan } from "@/lib/mcb-pi-stellar-sync";
import { walletCronSecret } from "@/lib/usdt-wallet-features";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(req: Request) {
  const secret = req.headers.get("x-cron-secret") ?? "";
  if (!walletCronSecret() || secret !== walletCronSecret()) {
    return NextResponse.json({ message: "Forbidden" }, { status: 403 });
  }
  if (!isMcbUtilityDepositAutoEnabled()) {
    return NextResponse.json({ ok: true, skipped: "mcb_utility_deposit_auto_disabled" });
  }
  const out = await runMcbUtilityDepositScan();
  return NextResponse.json({ ok: true, ...out });
}