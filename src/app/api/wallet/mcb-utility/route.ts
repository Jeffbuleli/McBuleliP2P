import { NextResponse } from "next/server";
import { z } from "zod";
import { isValidPiWalletPublicKey } from "@/lib/mcb-utility-config";
import { PI_MCB_TESTNET_ISSUER_G } from "@/lib/pi-mcb-public";
import {
  getMcbDepositPublicConfig,
  getMcbUtilityPendingWithdrawal,
  getMcbUtilitySummary,
  getMcbWithdrawPublicConfig,
  setPiWalletTestnetG,
} from "@/lib/mcb-utility-service";
import { getSessionUserId } from "@/lib/session";

export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const [summary, withdrawConfig, depositConfig, pendingWithdraw] = await Promise.all([
    getMcbUtilitySummary(userId),
    Promise.resolve(getMcbWithdrawPublicConfig()),
    Promise.resolve(getMcbDepositPublicConfig()),
    getMcbUtilityPendingWithdrawal(userId),
  ]);
  return NextResponse.json({
    balanceMcb: summary.balance,
    monthlyEarnedMcb: summary.monthlyEarned,
    monthlyCapMcb: summary.monthlyCap,
    piWalletTestnetG: summary.piWalletTestnetG,
    ledgerEnabled: summary.ledgerEnabled,
    bpMigrated: summary.migrated,
    piTestnetIssuer: PI_MCB_TESTNET_ISSUER_G,
    networkLabel: "Pi Testnet",
    withdraw: { config: withdrawConfig, pending: pendingWithdraw },
    deposit: { config: depositConfig },
  });
}

const patchSchema = z.object({
  piWalletTestnetG: z
    .string()
    .trim()
    .refine(isValidPiWalletPublicKey, { message: "invalid_pi_wallet_g" }),
});

export async function PATCH(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const body = await req.json().catch(() => null);
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }
  await setPiWalletTestnetG(userId, parsed.data.piWalletTestnetG);
  const summary = await getMcbUtilitySummary(userId);
  return NextResponse.json({
    piWalletTestnetG: summary.piWalletTestnetG,
  });
}