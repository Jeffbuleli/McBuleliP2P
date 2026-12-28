import { ensureUserMcbUtilityCutover } from "@/lib/mcb-bp-migration-service";
import { isMcbUtilityLedgerEnabled } from "@/lib/mcb-utility-config";
import {
  getMcbUtilityBalance,
  tryPeerTransferMcbUtility,
} from "@/lib/mcb-utility-service";

/** Flat McB platform fee for transfers, withdrawals, etc. (default 1). */
export function platformMcbServiceFeeAmount(): number {
  const n = Number(process.env.PLATFORM_MCB_SERVICE_FEE ?? "1");
  if (!Number.isFinite(n) || n < 0) return 1;
  return n;
}

function platformFeeTreasuryUserId(): string | null {
  const id =
    process.env.MCB_FEE_TREASURY_USER_ID?.trim() ||
    process.env.P2P_FEE_TREASURY_USER_ID?.trim();
  return id || null;
}

export async function chargePlatformMcbServiceFee(args: {
  userId: string;
  memo: string;
}): Promise<{ ok: true } | { ok: false; code: string }> {
  const fee = platformMcbServiceFeeAmount();
  if (fee <= 0) return { ok: true };
  if (!isMcbUtilityLedgerEnabled()) {
    return { ok: false, code: "mcb_ledger_disabled" };
  }
  const treasury = platformFeeTreasuryUserId();
  if (!treasury) return { ok: true };

  await ensureUserMcbUtilityCutover(args.userId);
  await ensureUserMcbUtilityCutover(treasury);

  const bal = await getMcbUtilityBalance(args.userId);
  if (bal + 1e-9 < fee) {
    return { ok: false, code: "platform_fee_insufficient_mcb" };
  }

  const xfer = await tryPeerTransferMcbUtility({
    fromUserId: args.userId,
    toUserId: treasury,
    amountMcb: fee,
    memo: args.memo,
  });
  if (!xfer.ok) return { ok: false, code: xfer.message };
  return { ok: true };
}