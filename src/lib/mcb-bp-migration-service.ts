import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import {
  getDb,
  mcbClaims,
  mcbUtilityLedger,
  rewardPointLedger,
  users,
} from "@/db";
import { isMcbUtilityLedgerEnabled } from "@/lib/mcb-utility-config";
import {
  bpToMcbUtilityAmount,
  formatMcbUtilityAmount,
  getMcbBpMigrationMaxTotalMcb,
  LEGACY_BP_PER_MCB,
} from "@/lib/mcb-utility-config";
import { MCB_CLAIM_STATUS } from "@/lib/mcb-token-config";

const MIGRATION_NOTE = "bp_to_mcb_migration_v1";
const CLAIM_REJECT_REASON =
  "Converted to in-app McB utility (Pi). BSC claim queue closed.";

export type BpToMcbMigrationRow = {
  userId: string;
  email: string | null;
  bpBefore: number;
  mcbFromBp: number;
  mcbFromPendingClaim: number;
  mcbTotal: number;
};

export type BpToMcbMigrationPreview = {
  dryRun: boolean;
  ratioBpPerMcb: number;
  userCount: number;
  totalBpConverted: number;
  totalMcbCredited: number;
  pendingClaimsResolved: number;
  maxTotalMcbEnv: number | null;
  abortedOverCap: boolean;
  rows: BpToMcbMigrationRow[];
};

function parseMcbNumeric(v: string | number | null | undefined): number {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
}

async function loadMigrationCandidates(): Promise<
  {
    id: string;
    email: string | null;
    bp: number;
    migratedAt: Date | null;
  }[]
> {
  const db = getDb();
  return db
    .select({
      id: users.id,
      email: users.email,
      bp: users.buleliPointsBalance,
      migratedAt: users.bpToMcbMigratedAt,
    })
    .from(users)
    .where(isNull(users.bpToMcbMigratedAt));
}

async function pendingClaimMcbByUser(
  userIds: string[],
): Promise<Map<string, number>> {
  if (!userIds.length) return new Map();
  const db = getDb();
  const rows = await db
    .select({
      userId: mcbClaims.userId,
      mcbAmount: mcbClaims.mcbAmount,
    })
    .from(mcbClaims)
    .where(
      and(
        inArray(mcbClaims.userId, userIds),
        eq(mcbClaims.status, MCB_CLAIM_STATUS.PENDING),
      ),
    );
  const map = new Map<string, number>();
  for (const r of rows) {
    const prev = map.get(r.userId) ?? 0;
    map.set(r.userId, prev + parseMcbNumeric(r.mcbAmount));
  }
  return map;
}

export async function previewBpToMcbMigration(): Promise<BpToMcbMigrationPreview> {
  const candidates = await loadMigrationCandidates();
  const ids = candidates.map((c) => c.id);
  const pendingMap = await pendingClaimMcbByUser(ids);

  const rows: BpToMcbMigrationRow[] = [];
  let totalBp = 0;
  let totalMcb = 0;
  let pendingClaimsResolved = 0;

  for (const c of candidates) {
    const bpBefore = c.bp ?? 0;
    const mcbFromBp = bpToMcbUtilityAmount(bpBefore);
    const mcbFromPendingClaim = pendingMap.get(c.id) ?? 0;
    if (mcbFromPendingClaim > 0) pendingClaimsResolved += 1;
    const mcbTotal = mcbFromBp + mcbFromPendingClaim;

    totalBp += bpBefore;
    totalMcb += mcbTotal;
    rows.push({
      userId: c.id,
      email: c.email,
      bpBefore,
      mcbFromBp,
      mcbFromPendingClaim,
      mcbTotal,
    });
  }

  const maxCap = getMcbBpMigrationMaxTotalMcb();
  const abortedOverCap = maxCap != null && totalMcb > maxCap;

  return {
    dryRun: true,
    ratioBpPerMcb: LEGACY_BP_PER_MCB,
    userCount: rows.length,
    totalBpConverted: totalBp,
    totalMcbCredited: totalMcb,
    pendingClaimsResolved,
    maxTotalMcbEnv: maxCap,
    abortedOverCap,
    rows,
  };
}

async function migrateOneUserToMcbUtility(userId: string): Promise<void> {
  const db = getDb();
  await db.transaction(async (tx) => {
    const [user] = await tx
      .select({
        bp: users.buleliPointsBalance,
        migratedAt: users.bpToMcbMigratedAt,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (!user || user.migratedAt) return;

    const bpBefore = user.bp ?? 0;
    const mcbFromBp = bpToMcbUtilityAmount(bpBefore);

    const pendingRows = await tx
      .select({ id: mcbClaims.id, mcbAmount: mcbClaims.mcbAmount })
      .from(mcbClaims)
      .where(
        and(
          eq(mcbClaims.userId, userId),
          eq(mcbClaims.status, MCB_CLAIM_STATUS.PENDING),
        ),
      );

    let mcbFromClaim = 0;
    for (const pc of pendingRows) {
      mcbFromClaim += parseMcbNumeric(pc.mcbAmount);
      await tx
        .update(mcbClaims)
        .set({
          status: MCB_CLAIM_STATUS.REJECTED,
          rejectReason: CLAIM_REJECT_REASON,
          completedAt: new Date(),
        })
        .where(eq(mcbClaims.id, pc.id));
    }

    const credit = mcbFromBp + mcbFromClaim;
    const creditStr = formatMcbUtilityAmount(credit);
    if (credit <= 0 && bpBefore <= 0) {
      await tx
        .update(users)
        .set({ bpToMcbMigratedAt: new Date(), buleliPointsBalance: 0 })
        .where(eq(users.id, userId));
      return;
    }

    await tx
      .update(users)
      .set({
        buleliPointsBalance: 0,
        mcbUtilityBalance: sql`${users.mcbUtilityBalance} + ${creditStr}::numeric`,
        bpToMcbMigratedAt: new Date(),
      })
      .where(eq(users.id, userId));

    if (bpBefore > 0) {
      await tx.insert(rewardPointLedger).values({
        userId,
        amount: -bpBefore,
        grantType: null,
        note: MIGRATION_NOTE,
        meta: {
          mcbFromBp: formatMcbUtilityAmount(mcbFromBp),
          ratio: LEGACY_BP_PER_MCB,
        },
      });
    }

    if (credit > 0) {
      await tx.insert(mcbUtilityLedger).values({
        userId,
        amountMcb: creditStr,
        grantType: null,
        note: MIGRATION_NOTE,
        meta: {
          mcbFromBp: formatMcbUtilityAmount(mcbFromBp),
          mcbFromPendingClaim: formatMcbUtilityAmount(mcbFromClaim),
        },
      });
      await tx.insert(rewardPointLedger).values({
        userId,
        amount: 0,
        grantType: null,
        note: `${MIGRATION_NOTE}_mcb_credit`,
        meta: {
          mcbCredited: creditStr,
          mcbFromBp: formatMcbUtilityAmount(mcbFromBp),
          mcbFromPendingClaim: formatMcbUtilityAmount(mcbFromClaim),
        },
      });
    }
  });
}

/** Lazy cutover for signups after batch migration + ledger flag. */
export async function ensureUserMcbUtilityCutover(userId: string): Promise<void> {
  if (!isMcbUtilityLedgerEnabled()) return;
  const db = getDb();
  const [u] = await db
    .select({ migratedAt: users.bpToMcbMigratedAt })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (!u || u.migratedAt) return;
  await migrateOneUserToMcbUtility(userId);
}

export async function applyBpToMcbMigration(): Promise<
  BpToMcbMigrationPreview | { ok: false; code: string; preview: BpToMcbMigrationPreview }
> {
  const preview = await previewBpToMcbMigration();
  if (preview.abortedOverCap) {
    return { ok: false, code: "migration_over_max_total_mcb", preview };
  }
  if (preview.userCount === 0) {
    return { ...preview, dryRun: false };
  }

  for (const row of preview.rows) {
    await migrateOneUserToMcbUtility(row.userId);
  }

  return { ...preview, dryRun: false };
}
