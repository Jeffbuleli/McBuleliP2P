import crypto from "node:crypto";
import { and, asc, eq, inArray, isNull, lte, or } from "drizzle-orm";
import { getDb, withdrawalQueueJobs, withdrawals } from "@/db";
import { WithdrawalStatus } from "@/lib/status";
import {
  walletWithdrawAutoEnabled,
  walletWithdrawalBatchDelayMaxMinutes,
  walletWithdrawalBatchDelayMinMinutes,
} from "@/lib/usdt-wallet-features";
import {
  binanceWithdrawUsdt,
  binanceWithdrawHistoryById,
  binanceUsdtWithdrawFee,
  registerBinanceInternalWithdrawAddress,
} from "@/lib/binance";
import { okxWithdrawUsdt, okxWithdrawHistoryById, okxUsdtWithdrawFee } from "@/lib/okx";
import { createUserNotification } from "@/lib/notifications-service";
import {
  notifyWithdrawalCompletedEmail,
  notifyWithdrawalRejectedEmail,
} from "@/lib/email/wallet-crypto-notify";
import { runEmailTask } from "@/lib/email/schedule-email";
import type { NetworkId } from "@/lib/networks";
import { finalizeUsdtWithdrawFeeSplit } from "@/lib/withdraw-fee-split";
import { refundAndRejectWithdrawal } from "@/lib/withdraw-refund";
import { resolveUsdtWalletProvider } from "@/lib/usdt-wallet-provider";

export type WithdrawDecision = "AUTO_NOW" | "DELAYED_BATCH" | "MANUAL_REVIEW";

export async function enqueueWithdrawalJob(args: {
  withdrawalId: string;
  decision: WithdrawDecision;
}) {
  const db = getDb();
  const jitter =
    args.decision === "DELAYED_BATCH"
      ? Math.floor(
          (walletWithdrawalBatchDelayMinMinutes() +
            Math.random() *
              (walletWithdrawalBatchDelayMaxMinutes() -
                walletWithdrawalBatchDelayMinMinutes())) *
            60_000,
        )
      : 0;
  const runAfter = new Date(Date.now() + jitter);
  const idem = `wd:${args.withdrawalId}:v1`;
  await db
    .insert(withdrawalQueueJobs)
    .values({
      withdrawalId: args.withdrawalId,
      idempotencyKey: idem,
      status: "queued",
      runAfter,
      maxAttempts: 5,
    })
    .onConflictDoNothing();
}

const AUTO_REPAIR_STATUSES = [
  WithdrawalStatus.PENDING_AGENT,
  WithdrawalStatus.QUEUED,
  WithdrawalStatus.PROCESSING,
] as const;

/** Re-queue USDT CEX withdrawals that never got a worker job (e.g. keys added later). */
async function repairOrphanBinanceWithdrawals(): Promise<number> {
  if (!walletWithdrawAutoEnabled()) return 0;
  const provider = resolveUsdtWalletProvider();
  if (!provider) return 0;
  const db = getDb();
  const rows = await db
    .select({ id: withdrawals.id, status: withdrawals.status })
    .from(withdrawals)
    .where(
      and(
        eq(withdrawals.asset, "USDT"),
        eq(withdrawals.provider, provider),
        inArray(withdrawals.status, [...AUTO_REPAIR_STATUSES]),
      ),
    )
    .limit(30);

  let repaired = 0;
  for (const row of rows) {
    const [job] = await db
      .select({
        id: withdrawalQueueJobs.id,
        status: withdrawalQueueJobs.status,
      })
      .from(withdrawalQueueJobs)
      .where(eq(withdrawalQueueJobs.withdrawalId, row.id))
      .limit(1);

    if (job) {
      if (job.status === "done") continue;
      if (job.status === "queued" || job.status === "running") continue;
      await db
        .update(withdrawalQueueJobs)
        .set({
          status: "queued",
          runAfter: new Date(),
          attempts: 0,
          lastError: null,
          lockToken: null,
          lockedAt: null,
          updatedAt: new Date(),
        })
        .where(eq(withdrawalQueueJobs.id, job.id));
    } else {
      await enqueueWithdrawalJob({
        withdrawalId: row.id,
        decision: "AUTO_NOW",
      });
    }

    if (row.status === WithdrawalStatus.PENDING_AGENT) {
      await db
        .update(withdrawals)
        .set({ status: WithdrawalStatus.QUEUED, failureReason: null })
        .where(eq(withdrawals.id, row.id));
    }

    repaired++;
  }
  return repaired;
}

async function revertWithdrawalAfterFailure(args: {
  withdrawalId: string;
  priorStatus: string;
  error: string;
}) {
  const db = getDb();
  const status =
    args.priorStatus === WithdrawalStatus.DELAYED_BATCH
      ? WithdrawalStatus.DELAYED_BATCH
      : WithdrawalStatus.QUEUED;
  await db
    .update(withdrawals)
    .set({
      status,
      failureReason: args.error.slice(0, 1000),
    })
    .where(eq(withdrawals.id, args.withdrawalId));
}

async function releaseStaleRunningJobs(maxAgeMs = 10 * 60_000) {
  const db = getDb();
  const cutoff = new Date(Date.now() - maxAgeMs);
  await db
    .update(withdrawalQueueJobs)
    .set({
      status: "queued",
      lockToken: null,
      lockedAt: null,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(withdrawalQueueJobs.status, "running"),
        or(
          isNull(withdrawalQueueJobs.lockedAt),
          lte(withdrawalQueueJobs.lockedAt, cutoff),
        ),
      ),
    );
}

async function lockNextJob() {
  const db = getDb();
  const now = new Date();
  const [row] = await db
    .select()
    .from(withdrawalQueueJobs)
    .where(
      and(
        eq(withdrawalQueueJobs.status, "queued"),
        lte(withdrawalQueueJobs.runAfter, now),
      ),
    )
    .orderBy(asc(withdrawalQueueJobs.runAfter))
    .limit(1);
  if (!row) return null;

  const lockToken = crypto.randomUUID();
  const [locked] = await db
    .update(withdrawalQueueJobs)
    .set({
      status: "running",
      lockToken,
      lockedAt: now,
      updatedAt: now,
    })
    .where(
      and(
        eq(withdrawalQueueJobs.id, row.id),
        or(eq(withdrawalQueueJobs.status, "queued"), eq(withdrawalQueueJobs.status, "retry")),
      ),
    )
    .returning();
  return locked ?? null;
}

async function markFailed(jobId: string, error: string) {
  const db = getDb();
  const [job] = await db
    .select()
    .from(withdrawalQueueJobs)
    .where(eq(withdrawalQueueJobs.id, jobId))
    .limit(1);
  if (!job) return;
  const attempts = (job.attempts ?? 0) + 1;
  const terminal = attempts >= (job.maxAttempts ?? 5);
  await db
    .update(withdrawalQueueJobs)
    .set({
      status: terminal ? "failed" : "retry",
      attempts,
      runAfter: new Date(Date.now() + Math.min(60, attempts * 5) * 60_000),
      lastError: error.slice(0, 1000),
      updatedAt: new Date(),
    })
    .where(eq(withdrawalQueueJobs.id, jobId));

  if (terminal) {
    await autoRefundFailedWithdrawal(job.withdrawalId, error);
  }
}

async function autoRefundFailedWithdrawal(withdrawalId: string, error: string) {
  const db = getDb();
  const [w] = await db
    .select()
    .from(withdrawals)
    .where(eq(withdrawals.id, withdrawalId))
    .limit(1);
  if (!w || w.externalId?.trim()) return;

  const reason =
    error.trim().slice(0, 500) ||
    "Automatic refund after repeated withdrawal failures.";

  const out = await refundAndRejectWithdrawal({
    withdrawalId,
    reason,
  });
  if (!out.ok) return;

  await createUserNotification({
    userId: w.userId,
    kind: "withdrawal_rejected",
    payload: {
      withdrawalId,
      asset: w.asset,
      reason,
    },
  });
  await runEmailTask(async () => {
    await notifyWithdrawalRejectedEmail({
      userId: w.userId,
      withdrawalId,
      asset: w.asset,
      amount: String(w.amount),
      fee: String(w.fee),
      networkCanonical: w.networkCanonical,
      address: w.toAddress,
      reason,
    });
  });
}

/** Refund withdrawals whose worker job is terminal but row still queued. */
async function repairTerminalFailedWithdrawals(): Promise<number> {
  const db = getDb();
  const rows = await db
    .select({
      withdrawalId: withdrawalQueueJobs.withdrawalId,
      lastError: withdrawalQueueJobs.lastError,
    })
    .from(withdrawalQueueJobs)
    .innerJoin(
      withdrawals,
      eq(withdrawals.id, withdrawalQueueJobs.withdrawalId),
    )
    .where(
      and(
        eq(withdrawalQueueJobs.status, "failed"),
        inArray(withdrawals.status, [
          WithdrawalStatus.QUEUED,
          WithdrawalStatus.DELAYED_BATCH,
          WithdrawalStatus.PROCESSING,
          WithdrawalStatus.PENDING_AGENT,
        ]),
      ),
    )
    .limit(20);

  let repaired = 0;
  for (const row of rows) {
    await autoRefundFailedWithdrawal(
      row.withdrawalId,
      row.lastError ?? "withdrawal_failed",
    );
    repaired++;
  }
  return repaired;
}

async function markDone(args: { jobId: string; txid?: string | null; providerRef?: string | null }) {
  const db = getDb();
  await db
    .update(withdrawalQueueJobs)
    .set({
      status: "done",
      txid: args.txid ?? null,
      providerRef: args.providerRef ?? null,
      updatedAt: new Date(),
    })
    .where(eq(withdrawalQueueJobs.id, args.jobId));
}

async function executeJob(job: typeof withdrawalQueueJobs.$inferSelect): Promise<{
  ok: boolean;
  txid?: string;
  providerRef?: string;
  message?: string;
}> {
  const db = getDb();
  const [w] = await db
    .select()
    .from(withdrawals)
    .where(eq(withdrawals.id, job.withdrawalId))
    .limit(1);
  if (!w) return { ok: false, message: "withdrawal_not_found" };
  if (w.status === WithdrawalStatus.COMPLETED || w.status === WithdrawalStatus.REJECTED) {
    return { ok: true, message: "already_finalized" };
  }
  if (!walletWithdrawAutoEnabled()) {
    return { ok: false, message: "wallet_auto_withdraw_disabled" };
  }

  const priorStatus = w.status;

  if (
    w.status === WithdrawalStatus.QUEUED ||
    w.status === WithdrawalStatus.DELAYED_BATCH ||
    w.status === WithdrawalStatus.PROCESSING
  ) {
    await db
      .update(withdrawals)
      .set({ status: WithdrawalStatus.PROCESSING, failureReason: null })
      .where(eq(withdrawals.id, w.id));
  }

  if (w.asset.toUpperCase() === "USDT") {
    try {
      const network = w.networkCanonical as NetworkId;
      const provider = w.provider === "okx" ? "okx" : "binance";

      let sentId: string;
      let txid: string;
      let actualFee: number | null = null;
      let listFee = 0;
      let isInternalTransfer = false;

      if (provider === "okx") {
        const sent = await okxWithdrawUsdt({
          network,
          address: w.toAddress,
          netAmount: String(w.amount),
          tag: w.memoTo ?? undefined,
          clientId: w.id.replace(/-/g, "").slice(0, 32),
        });
        sentId = sent.id;
        const history = await okxWithdrawHistoryById(sent.id).catch(() => null);
        actualFee = history?.fee != null ? Number(history.fee) : null;
        listFee = await okxUsdtWithdrawFee(network).catch(() => 0);
        txid = history?.txId?.trim() || sent.id;
      } else {
        const sent = await binanceWithdrawUsdt({
          network,
          address: w.toAddress,
          netAmount: String(w.amount),
          tag: w.memoTo ?? undefined,
          withdrawOrderId: w.id,
        });
        sentId = sent.id;
        const history = await binanceWithdrawHistoryById(sent.id).catch(() => null);
        actualFee = history ? Number(history.transactionFee) : null;
        listFee = await binanceUsdtWithdrawFee(network).catch(() => 0);
        isInternalTransfer =
          history?.transferType === 1 ||
          (Number.isFinite(actualFee ?? NaN) && actualFee === 0) ||
          (history?.txId ?? "").trim().toLowerCase() === "internal";
        if (isInternalTransfer) {
          registerBinanceInternalWithdrawAddress({
            network,
            address: w.toAddress,
          });
        }
        const received = history ? Number(history.amount) : NaN;
        const expectedNet = Number(w.amount);
        if (
          Number.isFinite(received) &&
          Number.isFinite(expectedNet) &&
          !isInternalTransfer &&
          received + 1e-6 < expectedNet
        ) {
          console.warn("[withdraw-worker] recipient_amount_short", {
            withdrawalId: w.id,
            expectedNet,
            received,
            actualFee,
          });
        }
        txid = history?.txId?.trim() || sent.id;
      }

      const feeSplit = await finalizeUsdtWithdrawFeeSplit({
        network,
        userFeeUsdt: Number(w.fee),
        actualBinanceFeeUsdt: Number.isFinite(actualFee ?? NaN) ? actualFee : null,
        binanceListFeeUsdt: listFee,
      });

      await db
        .update(withdrawals)
        .set({
          status: WithdrawalStatus.COMPLETED,
          externalId: sentId,
          txid,
          providerFee: feeSplit.providerFee,
          platformFee: feeSplit.platformFee,
          completedAt: new Date(),
        })
        .where(eq(withdrawals.id, w.id));
      await createUserNotification({
        userId: w.userId,
        kind: "withdrawal_completed",
        payload: {
          withdrawalId: w.id,
          asset: w.asset,
          amount: String(w.amount),
          txid,
        },
      });
      await runEmailTask(async () => {
        await notifyWithdrawalCompletedEmail({
          userId: w.userId,
          withdrawalId: w.id,
          asset: w.asset,
          amount: String(w.amount),
          fee: String(w.fee),
          networkCanonical: w.networkCanonical,
          address: w.toAddress,
          txid,
        });
      });
      return {
        ok: true,
        providerRef: sentId,
        txid,
      };
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error("[withdraw-worker] usdt_withdraw_failed", {
        withdrawalId: w.id,
        provider: w.provider,
        error: msg,
      });
      await revertWithdrawalAfterFailure({
        withdrawalId: w.id,
        priorStatus,
        error: msg,
      });
      return { ok: false, message: msg };
    }
  }

  // PI/manual or unsupported stays in ops lane.
  await db
    .update(withdrawals)
    .set({ status: WithdrawalStatus.PENDING_AGENT })
    .where(eq(withdrawals.id, w.id));
  return { ok: true, message: "manual_lane" };
}

export async function runWithdrawalWorker(maxJobs = 20): Promise<{
  processed: number;
  completed: number;
  failed: number;
  repaired: number;
}> {
  await releaseStaleRunningJobs();
  const repaired = await repairOrphanBinanceWithdrawals();
  const refunded = await repairTerminalFailedWithdrawals();
  let processed = 0;
  let completed = 0;
  let failed = 0;
  for (let i = 0; i < maxJobs; i++) {
    const job = await lockNextJob();
    if (!job) break;
    processed++;
    const out = await executeJob(job);
    if (out.ok) {
      completed++;
      await markDone({
        jobId: job.id,
        txid: out.txid,
        providerRef: out.providerRef,
      });
    } else {
      failed++;
      await markFailed(job.id, out.message ?? "unknown_error");
    }
  }
  return { processed, completed, failed, repaired: repaired + refunded };
}

export async function runRetryFailedJobs(): Promise<{ reopened: number }> {
  const db = getDb();
  const rows = await db
    .update(withdrawalQueueJobs)
    .set({
      status: "queued",
      runAfter: new Date(),
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(withdrawalQueueJobs.status, "retry"),
        lte(withdrawalQueueJobs.runAfter, new Date()),
      ),
    )
    .returning({ id: withdrawalQueueJobs.id });
  return { reopened: rows.length };
}

