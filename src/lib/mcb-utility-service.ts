import { and, count, desc, eq, gte, inArray, sql } from "drizzle-orm";
import {
  getDb,
  mcbUtilityGrants,
  mcbUtilityLedger,
  mcbUtilityStellarDeposits,
  mcbUtilityWithdrawals,
  users,
} from "@/db";
import {
  formatMcbUtilityAmount,
  getMcbPiDepositPublicG,
  getMcbUtilityDepositMaxPerDay,
  getMcbUtilityDepositMin,
  getMcbUtilityWithdrawMaxPerDay,
  getMcbUtilityWithdrawMaxPerTx,
  getMcbUtilityWithdrawMin,
  isMcbUtilityDepositEnabled,
  isMcbUtilityInAppGrantsEnabled,
  isMcbUtilityLedgerEnabled,
  parseMcbUtilityAmount,
  isMcbUtilityWithdrawEnabled,
  isValidPiWalletPublicKey,
  REWARD_MONTHLY_EARN_CAP_MCB,
  rewardBpPointsToMcbAmount,
  spendBpCostToMcbAmount,
} from "@/lib/mcb-utility-config";
import {
  REWARD_POINTS,
  type RewardGrantType,
} from "@/lib/reward-points-config";

function monthStartUtc(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

function resolveMcbGrantAmount(grantType: string, bpOverride?: number): number {
  let bp = bpOverride;
  if (bp == null || !Number.isFinite(bp)) {
    if (grantType in REWARD_POINTS) {
      bp = REWARD_POINTS[grantType as RewardGrantType];
    } else {
      bp = 0;
    }
  }
  return rewardBpPointsToMcbAmount(bp);
}

export async function getMcbUtilityBalance(userId: string): Promise<number> {
  const db = getDb();
  const [u] = await db
    .select({ bal: users.mcbUtilityBalance })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  const n = Number(u?.bal ?? 0);
  return Number.isFinite(n) ? n : 0;
}

async function monthlyEarnedMcb(userId: string): Promise<number> {
  const db = getDb();
  const since = monthStartUtc();
  const [row] = await db
    .select({
      total: sql<string>`coalesce(sum(${mcbUtilityLedger.amountMcb}), 0)`,
    })
    .from(mcbUtilityLedger)
    .where(
      and(
        eq(mcbUtilityLedger.userId, userId),
        gte(mcbUtilityLedger.createdAt, since),
        sql`${mcbUtilityLedger.amountMcb} > 0`,
      ),
    );
  const n = Number(row?.total ?? 0);
  return Number.isFinite(n) ? n : 0;
}

async function userMcbMigrated(userId: string): Promise<boolean> {
  const db = getDb();
  const [u] = await db
    .select({ at: users.bpToMcbMigratedAt })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  return u?.at != null;
}

/**
 * Idempotent McB utility grant (M1). Use when MCB_UTILITY_LEDGER_ENABLED and user migrated.
 */
export async function tryGrantMcbUtility(args: {
  userId: string;
  grantType: string;
  idempotencyKey: string;
  bpPoints?: number;
  meta?: Record<string, unknown>;
  skipMonthlyCap?: boolean;
}): Promise<{ granted: boolean; amountMcb: number; balance: number }> {
  if (!isMcbUtilityLedgerEnabled() || !isMcbUtilityInAppGrantsEnabled()) {
    const bal = await getMcbUtilityBalance(args.userId);
    return { granted: false, amountMcb: 0, balance: bal };
  }
  if (!(await userMcbMigrated(args.userId))) {
    const bal = await getMcbUtilityBalance(args.userId);
    return { granted: false, amountMcb: 0, balance: bal };
  }

  const amountMcb = resolveMcbGrantAmount(args.grantType, args.bpPoints);
  if (amountMcb <= 0) {
    const bal = await getMcbUtilityBalance(args.userId);
    return { granted: false, amountMcb: 0, balance: bal };
  }

  if (!args.skipMonthlyCap) {
    const earned = await monthlyEarnedMcb(args.userId);
    if (earned + amountMcb > REWARD_MONTHLY_EARN_CAP_MCB + 1e-7) {
      const bal = await getMcbUtilityBalance(args.userId);
      return { granted: false, amountMcb: 0, balance: bal };
    }
  }

  const db = getDb();
  const amountStr = formatMcbUtilityAmount(amountMcb);
  try {
    return await db.transaction(async (tx) => {
      const [inserted] = await tx
        .insert(mcbUtilityGrants)
        .values({
          userId: args.userId,
          grantType: args.grantType,
          idempotencyKey: args.idempotencyKey,
          amountMcb: amountStr,
          meta: args.meta ?? null,
        })
        .onConflictDoNothing({
          target: [mcbUtilityGrants.userId, mcbUtilityGrants.idempotencyKey],
        })
        .returning({ id: mcbUtilityGrants.id });

      if (!inserted) {
        const bal = await getMcbUtilityBalance(args.userId);
        return { granted: false, amountMcb: 0, balance: bal };
      }

      await tx.insert(mcbUtilityLedger).values({
        userId: args.userId,
        amountMcb: amountStr,
        grantType: args.grantType,
        meta: args.meta ?? null,
      });
      const [row] = await tx
        .update(users)
        .set({
          mcbUtilityBalance: sql`${users.mcbUtilityBalance} + ${amountStr}::numeric`,
        })
        .where(eq(users.id, args.userId))
        .returning({ bal: users.mcbUtilityBalance });
      const balance = Number(row?.bal ?? 0);
      return { granted: true, amountMcb, balance };
    });
  } catch (e: unknown) {
    const blob = errorMessageChain(e);
    if (
      blob.includes("mcb_utility_grants_user_idempotency_unique") ||
      blob.includes("duplicate key")
    ) {
      const bal = await getMcbUtilityBalance(args.userId);
      return { granted: false, amountMcb: 0, balance: bal };
    }
    throw e;
  }
}

function errorMessageChain(e: unknown): string {
  const parts: string[] = [];
  let cur: unknown = e;
  for (let depth = 0; depth < 6 && cur; depth += 1) {
    parts.push(String(cur));
    if (cur instanceof Error && cur.cause) {
      cur = cur.cause;
    } else if (typeof cur === "object" && cur !== null && "cause" in cur) {
      cur = (cur as { cause?: unknown }).cause;
    } else {
      break;
    }
  }
  return parts.join(" ");
}

export async function getMcbUtilitySummary(userId: string): Promise<{
  balance: number;
  monthlyEarned: number;
  monthlyCap: number;
  piWalletTestnetG: string | null;
  ledgerEnabled: boolean;
  migrated: boolean;
}> {
  const [balance, monthlyEarned, migrated] = await Promise.all([
    getMcbUtilityBalance(userId),
    monthlyEarnedMcb(userId),
    userMcbMigrated(userId),
  ]);
  const db = getDb();
  const [u] = await db
    .select({ g: users.piWalletTestnetG })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  return {
    balance,
    monthlyEarned,
    monthlyCap: REWARD_MONTHLY_EARN_CAP_MCB,
    piWalletTestnetG: u?.g?.trim() || null,
    ledgerEnabled: isMcbUtilityLedgerEnabled(),
    migrated,
  };
}

export async function setPiWalletTestnetG(
  userId: string,
  g: string,
): Promise<void> {
  const db = getDb();
  await db
    .update(users)
    .set({ piWalletTestnetG: g.trim() })
    .where(eq(users.id, userId));
}

export async function userUsesMcbUtilityLedger(userId: string): Promise<boolean> {
  if (!isMcbUtilityLedgerEnabled()) return false;
  return userMcbMigrated(userId);
}

export type McbLedgerRow = {
  id: string;
  amountMcb: number;
  grantType: string | null;
  note: string | null;
  createdAt: string;
};

export async function listMcbUtilityLedger(
  userId: string,
  limit: number,
  offset = 0,
): Promise<McbLedgerRow[]> {
  const db = getDb();
  const rows = await db
    .select()
    .from(mcbUtilityLedger)
    .where(eq(mcbUtilityLedger.userId, userId))
    .orderBy(sql`${mcbUtilityLedger.createdAt} desc`)
    .limit(limit)
    .offset(offset);
  return rows.map((r) => ({
    id: r.id,
    amountMcb: Number(r.amountMcb),
    grantType: r.grantType,
    note: r.note,
    createdAt: r.createdAt.toISOString(),
  }));
}

const MCB_WITHDRAW_NOTE_PREFIX = "mcb_utility_withdraw:";

export async function attachMcbLedgerWithdrawStatuses<
  T extends { note: string | null },
>(rows: T[]): Promise<(T & { mcbWithdrawStatus?: string | null })[]> {
  const ids = rows
    .map((r) => {
      const n = r.note ?? "";
      if (!n.startsWith(MCB_WITHDRAW_NOTE_PREFIX) || n.startsWith("mcb_utility_withdraw_refund:")) {
        return null;
      }
      return n.slice(MCB_WITHDRAW_NOTE_PREFIX.length).trim() || null;
    })
    .filter((id): id is string => Boolean(id));
  if (ids.length === 0) {
    return rows.map((r) => ({ ...r, mcbWithdrawStatus: null }));
  }
  const db = getDb();
  const wrows = await db
    .select({
      id: mcbUtilityWithdrawals.id,
      status: mcbUtilityWithdrawals.status,
    })
    .from(mcbUtilityWithdrawals)
    .where(inArray(mcbUtilityWithdrawals.id, ids));
  const byId = new Map(wrows.map((w) => [w.id, w.status]));
  return rows.map((r) => {
    const n = r.note ?? "";
    if (!n.startsWith(MCB_WITHDRAW_NOTE_PREFIX) || n.startsWith("mcb_utility_withdraw_refund:")) {
      return { ...r, mcbWithdrawStatus: null };
    }
    const id = n.slice(MCB_WITHDRAW_NOTE_PREFIX.length).trim();
    return { ...r, mcbWithdrawStatus: byId.get(id) ?? null };
  });
}

export async function countMcbUtilityLedger(userId: string): Promise<number> {
  const db = getDb();
  const [row] = await db
    .select({ n: count() })
    .from(mcbUtilityLedger)
    .where(eq(mcbUtilityLedger.userId, userId));
  return Number(row?.n ?? 0);
}

export async function countMcbUtilityLedgerNotesToday(
  userId: string,
  notePrefix: string,
): Promise<number> {
  const db = getDb();
  const since = new Date();
  since.setUTCHours(0, 0, 0, 0);
  const [row] = await db
    .select({ n: count() })
    .from(mcbUtilityLedger)
    .where(
      and(
        eq(mcbUtilityLedger.userId, userId),
        gte(mcbUtilityLedger.createdAt, since),
        sql`${mcbUtilityLedger.note} like ${`${notePrefix}%`}`,
      ),
    );
  return Number(row?.n ?? 0);
}

export async function trySpendMcbUtility(args: {
  userId: string;
  costBp: number;
  note: string;
  meta?: Record<string, unknown>;
}): Promise<{ ok: true; balance: number } | { ok: false; message: string }> {
  const amountMcb = spendBpCostToMcbAmount(args.costBp);
  if (amountMcb <= 0) {
    return { ok: false, message: "points_insufficient_balance" };
  }
  const amountStr = formatMcbUtilityAmount(amountMcb);

  const db = getDb();
  try {
    const balance = await db.transaction(async (tx) => {
      const [deducted] = await tx
        .update(users)
        .set({
          mcbUtilityBalance: sql`${users.mcbUtilityBalance} - ${amountStr}::numeric`,
        })
        .where(
          and(
            eq(users.id, args.userId),
            sql`${users.mcbUtilityBalance} >= ${amountStr}::numeric`,
          ),
        )
        .returning({ bal: users.mcbUtilityBalance });
      if (!deducted) throw new Error("points_insufficient_balance");

      await tx.insert(mcbUtilityLedger).values({
        userId: args.userId,
        amountMcb: `-${amountStr}`,
        grantType: null,
        note: args.note,
        meta: args.meta ?? null,
      });
      return Number(deducted.bal);
    });
    return { ok: true, balance };
  } catch (e) {
    const msg = e instanceof Error ? e.message : "points_spend_failed";
    if (msg.includes("insufficient")) {
      return { ok: false, message: "points_insufficient_balance" };
    }
    return { ok: false, message: "points_spend_failed" };
  }
}

/** Tip / P2P-style McB transfer between migrated users. */
export async function tryTransferMcbUtility(args: {
  fromUserId: string;
  toUserId: string;
  costBp: number;
  noteOut: string;
  noteIn: string;
  meta?: Record<string, unknown>;
}): Promise<
  | { ok: true; tipperBalance: number; recipientBalance: number }
  | { ok: false; message: string }
> {
  const amountMcb = spendBpCostToMcbAmount(args.costBp);
  const amountStr = formatMcbUtilityAmount(amountMcb);
  const db = getDb();
  try {
    const balances = await db.transaction(async (tx) => {
      const [debited] = await tx
        .update(users)
        .set({
          mcbUtilityBalance: sql`${users.mcbUtilityBalance} - ${amountStr}::numeric`,
        })
        .where(
          and(
            eq(users.id, args.fromUserId),
            sql`${users.mcbUtilityBalance} >= ${amountStr}::numeric`,
          ),
        )
        .returning({ bal: users.mcbUtilityBalance });
      if (!debited) throw new Error("tip_insufficient_bp");

      const [credited] = await tx
        .update(users)
        .set({
          mcbUtilityBalance: sql`${users.mcbUtilityBalance} + ${amountStr}::numeric`,
        })
        .where(eq(users.id, args.toUserId))
        .returning({ bal: users.mcbUtilityBalance });
      if (!credited) throw new Error("tip_not_found");

      await tx.insert(mcbUtilityLedger).values({
        userId: args.fromUserId,
        amountMcb: `-${amountStr}`,
        grantType: null,
        note: args.noteOut,
        meta: args.meta ?? null,
      });
      await tx.insert(mcbUtilityLedger).values({
        userId: args.toUserId,
        amountMcb: amountStr,
        grantType: null,
        note: args.noteIn,
        meta: args.meta ?? null,
      });
      return {
        tipperBalance: Number(debited.bal),
        recipientBalance: Number(credited.bal),
      };
    });
    return { ok: true, ...balances };
  } catch (e) {
    const msg = e instanceof Error ? e.message : "tip_failed";
    if (msg.includes("insufficient")) {
      return { ok: false, message: "tip_insufficient_bp" };
    }
    return { ok: false, message: msg };
  }
}

/** In-app McB transfer (same flow as USDT/PI internal send). */
export async function tryPeerTransferMcbUtility(args: {
  fromUserId: string;
  toUserId: string;
  amountMcb: number;
  memo?: string | null;
}): Promise<
  | { ok: true; senderBalance: number; recipientBalance: number }
  | { ok: false; message: string }
> {
  if (!isMcbUtilityLedgerEnabled()) {
    return { ok: false, message: "wallet_transfer_invalid_asset" };
  }
  if (!(await userMcbMigrated(args.fromUserId))) {
    return { ok: false, message: "mcb_transfer_not_available" };
  }
  if (!(await userMcbMigrated(args.toUserId))) {
    return { ok: false, message: "wallet_transfer_user_not_found" };
  }
  if (args.fromUserId === args.toUserId) {
    return { ok: false, message: "wallet_transfer_self" };
  }
  const minMcb = getMcbUtilityWithdrawMin();
  if (args.amountMcb + 1e-9 < minMcb) {
    return { ok: false, message: "wallet_transfer_invalid_amount" };
  }
  const amountStr = formatMcbUtilityAmount(args.amountMcb);
  const meta = args.memo ? { memo: args.memo } : null;
  const db = getDb();
  try {
    const balances = await db.transaction(async (tx) => {
      const [debited] = await tx
        .update(users)
        .set({
          mcbUtilityBalance: sql`${users.mcbUtilityBalance} - ${amountStr}::numeric`,
        })
        .where(
          and(
            eq(users.id, args.fromUserId),
            sql`${users.mcbUtilityBalance} >= ${amountStr}::numeric`,
          ),
        )
        .returning({ bal: users.mcbUtilityBalance });
      if (!debited) throw new Error("wallet_insufficient_balance");

      const [credited] = await tx
        .update(users)
        .set({
          mcbUtilityBalance: sql`${users.mcbUtilityBalance} + ${amountStr}::numeric`,
        })
        .where(eq(users.id, args.toUserId))
        .returning({ bal: users.mcbUtilityBalance });
      if (!credited) throw new Error("wallet_transfer_failed");

      await tx.insert(mcbUtilityLedger).values({
        userId: args.fromUserId,
        amountMcb: `-${amountStr}`,
        grantType: null,
        note: `mcb_utility_transfer_out:${args.toUserId}`,
        meta,
      });
      await tx.insert(mcbUtilityLedger).values({
        userId: args.toUserId,
        amountMcb: amountStr,
        grantType: null,
        note: `mcb_utility_transfer_in:${args.fromUserId}`,
        meta,
      });
      return {
        senderBalance: Number(debited.bal),
        recipientBalance: Number(credited.bal),
      };
    });
    return { ok: true, ...balances };
  } catch (e) {
    const msg = e instanceof Error ? e.message : "wallet_transfer_failed";
    if (msg.includes("insufficient")) {
      return { ok: false, message: "wallet_insufficient_balance" };
    }
    return { ok: false, message: msg };
  }
}

export async function transferMcbUtilityFromAmountString(args: {
  fromUserId: string;
  toUserId: string;
  amountStr: string;
  memo?: string | null;
}): Promise<
  | { ok: true; senderBalance: number; recipientBalance: number }
  | { ok: false; message: string }
> {
  const amountMcb = parseMcbUtilityAmount(args.amountStr);
  if (!amountMcb) {
    return { ok: false, message: "wallet_transfer_invalid_amount" };
  }
  return tryPeerTransferMcbUtility({
    fromUserId: args.fromUserId,
    toUserId: args.toUserId,
    amountMcb,
    memo: args.memo,
  });
}

/** BP-compatible balance for legacy UI (`floor(McB × 100)`). */
export function mcbBalanceToLegacyBpDisplay(mcb: number): number {
  return Math.floor(mcb * 100);
}

export const MCB_UTILITY_WITHDRAW_STATUS = {
  PENDING: "pending",
  PROCESSING: "processing",
  COMPLETED: "completed",
  REJECTED: "rejected",
} as const;

export type McbUtilityWithdrawStatus =
  (typeof MCB_UTILITY_WITHDRAW_STATUS)[keyof typeof MCB_UTILITY_WITHDRAW_STATUS];

function isStellarTxHash(txHash: string): boolean {
  return /^[a-fA-F0-9]{64}$/.test(txHash.trim());
}

export type AdminMcbUtilityWithdrawRow = {
  id: string;
  userId: string;
  userEmail: string;
  amountMcb: string;
  destinationG: string;
  network: string;
  status: string;
  txHash: string | null;
  rejectReason: string | null;
  createdAt: string;
  completedAt: string | null;
};

export async function listAdminMcbUtilityWithdrawals(args?: {
  status?: McbUtilityWithdrawStatus;
  limit?: number;
}): Promise<AdminMcbUtilityWithdrawRow[]> {
  const limit = Math.min(200, Math.max(1, args?.limit ?? 100));
  const db = getDb();
  const conditions = args?.status
    ? eq(mcbUtilityWithdrawals.status, args.status)
    : undefined;

  const rows = await db
    .select({
      id: mcbUtilityWithdrawals.id,
      userId: mcbUtilityWithdrawals.userId,
      userEmail: users.email,
      amountMcb: mcbUtilityWithdrawals.amountMcb,
      destinationG: mcbUtilityWithdrawals.destinationG,
      network: mcbUtilityWithdrawals.network,
      status: mcbUtilityWithdrawals.status,
      txHash: mcbUtilityWithdrawals.txHash,
      rejectReason: mcbUtilityWithdrawals.rejectReason,
      createdAt: mcbUtilityWithdrawals.createdAt,
      completedAt: mcbUtilityWithdrawals.completedAt,
    })
    .from(mcbUtilityWithdrawals)
    .innerJoin(users, eq(mcbUtilityWithdrawals.userId, users.id))
    .where(conditions)
    .orderBy(desc(mcbUtilityWithdrawals.createdAt))
    .limit(limit);

  return rows.map((r) => ({
    id: r.id,
    userId: r.userId,
    userEmail: r.userEmail,
    amountMcb: r.amountMcb?.toString?.() ?? String(r.amountMcb),
    destinationG: r.destinationG,
    network: r.network,
    status: r.status,
    txHash: r.txHash,
    rejectReason: r.rejectReason,
    createdAt: r.createdAt.toISOString(),
    completedAt: r.completedAt?.toISOString() ?? null,
  }));
}

export async function getMcbUtilityWithdrawalById(
  withdrawalId: string,
): Promise<{
  id: string;
  userId: string;
  amountMcb: number;
  destinationG: string;
  network: string;
  status: string;
} | null> {
  const db = getDb();
  const [row] = await db
    .select()
    .from(mcbUtilityWithdrawals)
    .where(eq(mcbUtilityWithdrawals.id, withdrawalId))
    .limit(1);
  if (!row) return null;
  return {
    id: row.id,
    userId: row.userId,
    amountMcb: Number(row.amountMcb),
    destinationG: row.destinationG,
    network: row.network,
    status: row.status,
  };
}

export async function completeMcbUtilityWithdraw(args: {
  withdrawalId: string;
  txHash: string;
  staffUserId?: string | null;
}): Promise<{ ok: true } | { ok: false; code: string }> {
  const txHash = args.txHash.trim();
  if (!isStellarTxHash(txHash)) {
    return { ok: false, code: "mcb_withdraw_invalid_tx" };
  }

  const db = getDb();
  const [row] = await db
    .select()
    .from(mcbUtilityWithdrawals)
    .where(eq(mcbUtilityWithdrawals.id, args.withdrawalId))
    .limit(1);

  if (!row) return { ok: false, code: "mcb_withdraw_not_found" };
  if (
    row.status !== MCB_UTILITY_WITHDRAW_STATUS.PENDING &&
    row.status !== MCB_UTILITY_WITHDRAW_STATUS.PROCESSING
  ) {
    return { ok: false, code: "mcb_withdraw_not_pending" };
  }

  await db
    .update(mcbUtilityWithdrawals)
    .set({
      status: MCB_UTILITY_WITHDRAW_STATUS.COMPLETED,
      txHash,
      processedByUserId: args.staffUserId ?? null,
      completedAt: new Date(),
    })
    .where(eq(mcbUtilityWithdrawals.id, args.withdrawalId));

  return { ok: true };
}

export async function rejectMcbUtilityWithdraw(args: {
  withdrawalId: string;
  reason: string;
  staffUserId?: string | null;
}): Promise<{ ok: true } | { ok: false; code: string }> {
  const reason = args.reason.trim().slice(0, 500);
  if (reason.length < 3) {
    return { ok: false, code: "mcb_withdraw_reject_reason_required" };
  }

  const db = getDb();
  try {
    await db.transaction(async (tx) => {
      const [row] = await tx
        .select()
        .from(mcbUtilityWithdrawals)
        .where(eq(mcbUtilityWithdrawals.id, args.withdrawalId))
        .limit(1);

      if (!row) throw new Error("mcb_withdraw_not_found");
      if (
        row.status !== MCB_UTILITY_WITHDRAW_STATUS.PENDING &&
        row.status !== MCB_UTILITY_WITHDRAW_STATUS.PROCESSING
      ) {
        throw new Error("mcb_withdraw_not_pending");
      }

      const amountStr = formatMcbUtilityAmount(Number(row.amountMcb));

      await tx
        .update(mcbUtilityWithdrawals)
        .set({
          status: MCB_UTILITY_WITHDRAW_STATUS.REJECTED,
          processingStartedAt: null,
          rejectReason: reason,
          processedByUserId: args.staffUserId ?? null,
          completedAt: new Date(),
        })
        .where(eq(mcbUtilityWithdrawals.id, args.withdrawalId));

      await tx
        .update(users)
        .set({
          mcbUtilityBalance: sql`${users.mcbUtilityBalance} + ${amountStr}::numeric`,
        })
        .where(eq(users.id, row.userId));

      await tx.insert(mcbUtilityLedger).values({
        userId: row.userId,
        amountMcb: amountStr,
        grantType: null,
        note: `mcb_utility_withdraw_refund:${row.id}`,
        meta: { withdrawalId: row.id, reason },
      });
    });
    return { ok: true };
  } catch (e) {
    const msg = e instanceof Error ? e.message : "mcb_withdraw_reject_failed";
    return { ok: false, code: msg };
  }
}

export type McbWithdrawPublicConfig = {
  enabled: boolean;
  minMcb: number;
  maxPerTxMcb: number;
  maxPerDayMcb: number;
};

export function getMcbWithdrawPublicConfig(): McbWithdrawPublicConfig {
  return {
    enabled: isMcbUtilityWithdrawEnabled() && isMcbUtilityLedgerEnabled(),
    minMcb: getMcbUtilityWithdrawMin(),
    maxPerTxMcb: getMcbUtilityWithdrawMaxPerTx(),
    maxPerDayMcb: getMcbUtilityWithdrawMaxPerDay(),
  };
}

export type McbDepositPublicConfig = {
  enabled: boolean;
  minMcb: number;
  treasuryG: string | null;
  assetCode: string;
};

export function getMcbDepositPublicConfig(): McbDepositPublicConfig {
  const treasuryG = getMcbPiDepositPublicG();
  return {
    enabled: isMcbUtilityDepositEnabled() && Boolean(treasuryG),
    minMcb: getMcbUtilityDepositMin(),
    treasuryG: treasuryG || null,
    assetCode: "McB",
  };
}

export async function creditMcbUtilityFromStellarDeposit(args: {
  userId: string;
  sourceG: string;
  destinationG: string;
  amountMcb: number;
  stellarTxHash: string;
}): Promise<{ ok: true } | { ok: false; code: string }> {
  if (!isMcbUtilityDepositEnabled()) {
    return { ok: false, code: "mcb_deposit_disabled" };
  }
  if (!(await userMcbMigrated(args.userId))) {
    return { ok: false, code: "mcb_not_migrated" };
  }
  const txHash = args.stellarTxHash.trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(txHash)) {
    return { ok: false, code: "mcb_deposit_invalid_tx" };
  }
  const minMcb = getMcbUtilityDepositMin();
  if (args.amountMcb + 1e-9 < minMcb) {
    return { ok: false, code: "mcb_deposit_below_min" };
  }

  const maxDay = getMcbUtilityDepositMaxPerDay();
  const db = getDb();
  if (maxDay != null) {
    const since = new Date();
    since.setUTCHours(0, 0, 0, 0);
    const [dayRow] = await db
      .select({
        total: sql<string>`coalesce(sum(${mcbUtilityStellarDeposits.amountMcb}), 0)`,
      })
      .from(mcbUtilityStellarDeposits)
      .where(
        and(
          eq(mcbUtilityStellarDeposits.userId, args.userId),
          gte(mcbUtilityStellarDeposits.createdAt, since),
        ),
      );
    const dayTotal = Number(dayRow?.total ?? 0);
    if (dayTotal + args.amountMcb - 1e-9 > maxDay) {
      return { ok: false, code: "mcb_deposit_daily_limit" };
    }
  }

  const amountStr = formatMcbUtilityAmount(args.amountMcb);
  try {
    await db.transaction(async (tx) => {
      await tx.insert(mcbUtilityStellarDeposits).values({
        userId: args.userId,
        sourceG: args.sourceG,
        destinationG: args.destinationG,
        amountMcb: amountStr,
        stellarTxHash: txHash,
        network: "pi_testnet",
      });

      await tx
        .update(users)
        .set({
          mcbUtilityBalance: sql`${users.mcbUtilityBalance} + ${amountStr}::numeric`,
        })
        .where(eq(users.id, args.userId));

      await tx.insert(mcbUtilityLedger).values({
        userId: args.userId,
        amountMcb: amountStr,
        grantType: null,
        note: `mcb_utility_deposit:${txHash.slice(0, 20)}`,
        meta: {
          stellarTxHash: txHash,
          sourceG: args.sourceG,
          destinationG: args.destinationG,
        },
      });
    });
    return { ok: true };
  } catch (e) {
    const msg = e instanceof Error ? e.message : "mcb_deposit_failed";
    if (msg.includes("mcb_utility_stellar_deposits_tx_unique")) {
      return { ok: false, code: "mcb_deposit_duplicate" };
    }
    return { ok: false, code: "mcb_deposit_failed" };
  }
}

export type McbPendingWithdrawal = {
  id: string;
  amountMcb: number;
  destinationG: string;
  status: string;
  createdAt: string;
};

export async function getMcbUtilityPendingWithdrawal(
  userId: string,
): Promise<McbPendingWithdrawal | null> {
  const db = getDb();
  const [row] = await db
    .select()
    .from(mcbUtilityWithdrawals)
    .where(
      and(
        eq(mcbUtilityWithdrawals.userId, userId),
        sql`${mcbUtilityWithdrawals.status} in ('pending', 'processing')`,
      ),
    )
    .orderBy(sql`${mcbUtilityWithdrawals.createdAt} desc`)
    .limit(1);
  if (!row) return null;
  return {
    id: row.id,
    amountMcb: Number(row.amountMcb),
    destinationG: row.destinationG,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function tryRequestMcbUtilityWithdraw(args: {
  userId: string;
  amountMcb: number;
}): Promise<
  | { ok: true; withdrawalId: string; balance: number }
  | { ok: false; code: string }
> {
  if (!isMcbUtilityWithdrawEnabled() || !isMcbUtilityLedgerEnabled()) {
    return { ok: false, code: "mcb_withdraw_disabled" };
  }
  if (!(await userMcbMigrated(args.userId))) {
    return { ok: false, code: "mcb_not_migrated" };
  }

  const minMcb = getMcbUtilityWithdrawMin();
  const maxTx = getMcbUtilityWithdrawMaxPerTx();
  const maxDay = getMcbUtilityWithdrawMaxPerDay();
  if (args.amountMcb + 1e-9 < minMcb) {
    return { ok: false, code: "mcb_withdraw_below_min" };
  }
  if (args.amountMcb - 1e-9 > maxTx) {
    return { ok: false, code: "mcb_withdraw_above_max_tx" };
  }

  const db = getDb();
  const [u] = await db
    .select({
      g: users.piWalletTestnetG,
      bal: users.mcbUtilityBalance,
    })
    .from(users)
    .where(eq(users.id, args.userId))
    .limit(1);
  const dest = u?.g?.trim() ?? "";
  if (!isValidPiWalletPublicKey(dest)) {
    return { ok: false, code: "mcb_withdraw_no_pi_wallet" };
  }

  const pending = await getMcbUtilityPendingWithdrawal(args.userId);
  if (pending) {
    return { ok: false, code: "mcb_withdraw_pending_exists" };
  }

  const since = new Date();
  since.setUTCHours(0, 0, 0, 0);
  const [dayRow] = await db
    .select({
      total: sql<string>`coalesce(sum(${mcbUtilityWithdrawals.amountMcb}), 0)`,
    })
    .from(mcbUtilityWithdrawals)
    .where(
      and(
        eq(mcbUtilityWithdrawals.userId, args.userId),
        gte(mcbUtilityWithdrawals.createdAt, since),
        sql`${mcbUtilityWithdrawals.status} in ('pending', 'completed')`,
      ),
    );
  const dayTotal = Number(dayRow?.total ?? 0);
  if (dayTotal + args.amountMcb - 1e-9 > maxDay) {
    return { ok: false, code: "mcb_withdraw_daily_limit" };
  }

  const balance = Number(u?.bal ?? 0);
  if (balance + 1e-9 < args.amountMcb) {
    return { ok: false, code: "points_insufficient_balance" };
  }

  const amountStr = formatMcbUtilityAmount(args.amountMcb);
  try {
    return await db.transaction(async (tx) => {
      const [w] = await tx
        .insert(mcbUtilityWithdrawals)
        .values({
          userId: args.userId,
          amountMcb: amountStr,
          destinationG: dest,
          network: "pi_testnet",
          status: "pending",
        })
        .returning({ id: mcbUtilityWithdrawals.id });
      if (!w) throw new Error("mcb_withdraw_failed");

      const [deducted] = await tx
        .update(users)
        .set({
          mcbUtilityBalance: sql`${users.mcbUtilityBalance} - ${amountStr}::numeric`,
        })
        .where(
          and(
            eq(users.id, args.userId),
            sql`${users.mcbUtilityBalance} >= ${amountStr}::numeric`,
          ),
        )
        .returning({ bal: users.mcbUtilityBalance });
      if (!deducted) throw new Error("points_insufficient_balance");

      await tx.insert(mcbUtilityLedger).values({
        userId: args.userId,
        amountMcb: `-${amountStr}`,
        grantType: null,
        note: `mcb_utility_withdraw:${w.id}`,
        meta: { withdrawalId: w.id, destinationG: dest },
      });

      return {
        ok: true as const,
        withdrawalId: w.id,
        balance: Number(deducted.bal),
      };
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "mcb_withdraw_failed";
    if (msg.includes("insufficient")) {
      return { ok: false, code: "points_insufficient_balance" };
    }
    return { ok: false, code: "mcb_withdraw_failed" };
  }
}