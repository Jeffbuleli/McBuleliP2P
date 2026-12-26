import {
  Asset,
  Horizon,
  Keypair,
  Operation,
  TransactionBuilder,
} from "@stellar/stellar-sdk";
import { and, eq, sql } from "drizzle-orm";
import {
  getDb,
  mcbUtilitySyncCursors,
  mcbUtilityWithdrawals,
  users,
} from "@/db";
import {
  formatMcbUtilityAmount,
  getMcbPiDepositPublicG,
  hasMcbPiDistributorSecret,
  isMcbUtilityDepositAutoEnabled,
  isMcbUtilityWithdrawAutoEnabled,
} from "@/lib/mcb-utility-config";
import {
  creditMcbUtilityFromStellarDeposit,
  completeMcbUtilityWithdraw,
  getMcbUtilityWithdrawalById,
  MCB_UTILITY_WITHDRAW_STATUS,
  rejectMcbUtilityWithdraw,
} from "@/lib/mcb-utility-service";
import { PI_MCB_ASSET_CODE, PI_MCB_TESTNET_ISSUER_G } from "@/lib/pi-mcb-public";

const PI_TESTNET = {
  horizon: "https://api.testnet.minepi.com",
  passphrase: "Pi Testnet",
};

const DEPOSIT_CURSOR_KEY = "pi_testnet_deposits";
const PROCESSING_STALE_MINUTES = 15;

function distributorSecret(): string {
  const shared = process.env.PI_MCB_DISTRIBUTOR_SECRET?.trim();
  if (shared) return shared;
  const test = process.env.PI_MCB_DISTRIBUTOR_SECRET_TESTNET?.trim();
  if (!test) throw new Error("missing_distributor_secret");
  return test;
}

function mcbAsset(): Asset {
  return new Asset(PI_MCB_ASSET_CODE, PI_MCB_TESTNET_ISSUER_G);
}

function server(): Horizon.Server {
  return new Horizon.Server(PI_TESTNET.horizon);
}

async function baseFee(srv: Horizon.Server): Promise<string> {
  const response = await srv.ledgers().order("desc").limit(1).call();
  return String(response.records[0].base_fee_in_stroops);
}

async function accountHasAssetTrustline(
  srv: Horizon.Server,
  accountId: string,
  asset: Asset,
): Promise<boolean> {
  try {
    const acc = await srv.loadAccount(accountId);
    return acc.balances.some(
      (b) =>
        b.asset_type !== "native" &&
        b.asset_type !== "liquidity_pool_shares" &&
        b.asset_code === asset.getCode() &&
        b.asset_issuer === asset.getIssuer(),
    );
  } catch (e: unknown) {
    const status = (e as { response?: { status?: number } })?.response?.status;
    if (status === 404) return false;
    throw e;
  }
}

export async function releaseStaleMcbWithdrawProcessing(): Promise<number> {
  const db = getDb();
  const rows = await db.execute(sql`
    UPDATE mcb_utility_withdrawals
    SET status = ${MCB_UTILITY_WITHDRAW_STATUS.PENDING},
        processing_started_at = NULL
    WHERE status = ${MCB_UTILITY_WITHDRAW_STATUS.PROCESSING}
      AND processing_started_at IS NOT NULL
      AND processing_started_at < now() - (${PROCESSING_STALE_MINUTES}::int * interval '1 minute')
    RETURNING id
  `);
  return Array.isArray(rows) ? rows.length : 0;
}

async function claimNextWithdrawal(): Promise<string | null> {
  const db = getDb();
  const rows = await db.execute(sql`
    UPDATE mcb_utility_withdrawals
    SET status = ${MCB_UTILITY_WITHDRAW_STATUS.PROCESSING},
        processing_started_at = now()
    WHERE id = (
      SELECT id FROM mcb_utility_withdrawals
      WHERE status = ${MCB_UTILITY_WITHDRAW_STATUS.PENDING}
      ORDER BY created_at ASC
      FOR UPDATE SKIP LOCKED
      LIMIT 1
    )
    RETURNING id
  `);
  const first = Array.isArray(rows)
    ? (rows[0] as { id?: string } | undefined)
    : undefined;
  return first?.id ?? null;
}

export async function payMcbUtilityWithdrawal(
  withdrawalId: string,
): Promise<
  | { ok: true; txHash: string }
  | { ok: false; code: string; rejected?: boolean }
> {
  const row = await getMcbUtilityWithdrawalById(withdrawalId);
  if (!row) return { ok: false, code: "mcb_withdraw_not_found" };
  if (row.status !== MCB_UTILITY_WITHDRAW_STATUS.PROCESSING) {
    return { ok: false, code: "mcb_withdraw_not_processing" };
  }

  const srv = server();
  const asset = mcbAsset();
  const amount = formatMcbUtilityAmount(row.amountMcb);
  const distributorKp = Keypair.fromSecret(distributorSecret());

  const trustOk = await accountHasAssetTrustline(srv, row.destinationG, asset);
  if (!trustOk) {
    const rejected = await rejectMcbUtilityWithdraw({
      withdrawalId: row.id,
      reason: "Pi Wallet McB trustline missing on testnet",
      staffUserId: null,
    });
    return {
      ok: false,
      code: "mcb_withdraw_trustline_missing",
      rejected: rejected.ok,
    };
  }

  const distributorAccount = await srv.loadAccount(distributorKp.publicKey());
  let distributorBal = 0;
  for (const b of distributorAccount.balances) {
    if (
      b.asset_type !== "native" &&
      b.asset_type !== "liquidity_pool_shares" &&
      "asset_code" in b &&
      b.asset_code === asset.getCode() &&
      b.asset_issuer === asset.getIssuer()
    ) {
      distributorBal = Number(b.balance);
    }
  }
  if (distributorBal + 1e-7 < Number(amount)) {
    await releaseWithdrawalToPending(withdrawalId);
    return { ok: false, code: "mcb_withdraw_treasury_low" };
  }

  const fee = await baseFee(srv);
  const payTx = new TransactionBuilder(
    await srv.loadAccount(distributorKp.publicKey()),
    {
      fee,
      networkPassphrase: PI_TESTNET.passphrase,
      timebounds: await srv.fetchTimebounds(90),
    },
  )
    .addOperation(
      Operation.payment({
        destination: row.destinationG,
        asset,
        amount,
      }),
    )
    .build();
  payTx.sign(distributorKp);

  let txHash: string;
  try {
    const result = await srv.submitTransaction(payTx);
    txHash = result.hash;
  } catch (e) {
    await releaseWithdrawalToPending(withdrawalId);
    const msg = e instanceof Error ? e.message : "stellar_submit_failed";
    console.error("[mcb-pi-withdraw]", msg);
    return { ok: false, code: "mcb_withdraw_stellar_failed" };
  }

  const done = await completeMcbUtilityWithdraw({
    withdrawalId: row.id,
    txHash,
    staffUserId: null,
  });
  if (!done.ok) {
    console.error("[mcb-pi-withdraw] paid on-chain but db failed", done.code, txHash);
    return { ok: false, code: done.code };
  }
  return { ok: true, txHash };
}

async function releaseWithdrawalToPending(withdrawalId: string): Promise<void> {
  const db = getDb();
  await db
    .update(mcbUtilityWithdrawals)
    .set({
      status: MCB_UTILITY_WITHDRAW_STATUS.PENDING,
      processingStartedAt: null,
    })
    .where(
      and(
        eq(mcbUtilityWithdrawals.id, withdrawalId),
        eq(mcbUtilityWithdrawals.status, MCB_UTILITY_WITHDRAW_STATUS.PROCESSING),
      ),
    );
}

export async function runMcbUtilityWithdrawWorker(limit = 5): Promise<{
  releasedStale: number;
  attempted: number;
  paid: number;
  errors: string[];
}> {
  if (!isMcbUtilityWithdrawAutoEnabled() || !hasMcbPiDistributorSecret()) {
    return { releasedStale: 0, attempted: 0, paid: 0, errors: ["auto_disabled"] };
  }

  const releasedStale = await releaseStaleMcbWithdrawProcessing();
  const errors: string[] = [];
  let attempted = 0;
  let paid = 0;

  for (let i = 0; i < limit; i += 1) {
    const id = await claimNextWithdrawal();
    if (!id) break;
    attempted += 1;
    const out = await payMcbUtilityWithdrawal(id);
    if (out.ok) {
      paid += 1;
    } else {
      errors.push(`${id}:${out.code}`);
    }
  }

  return { releasedStale, attempted, paid, errors };
}

type HorizonPayment = {
  id: string;
  type: string;
  transaction_hash: string;
  from: string;
  to: string;
  amount?: string;
  asset_type?: string;
  asset_code?: string;
  asset_issuer?: string;
};

async function getDepositCursor(): Promise<string | undefined> {
  const db = getDb();
  const [row] = await db
    .select()
    .from(mcbUtilitySyncCursors)
    .where(eq(mcbUtilitySyncCursors.key, DEPOSIT_CURSOR_KEY))
    .limit(1);
  return row?.cursor ?? undefined;
}

async function setDepositCursor(cursor: string): Promise<void> {
  const db = getDb();
  await db
    .insert(mcbUtilitySyncCursors)
    .values({ key: DEPOSIT_CURSOR_KEY, cursor, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: mcbUtilitySyncCursors.key,
      set: { cursor, updatedAt: new Date() },
    });
}

async function resolveUserByPiWalletG(fromG: string): Promise<string | null> {
  const db = getDb();
  const [row] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.piWalletTestnetG, fromG))
    .limit(1);
  return row?.id ?? null;
}

export async function runMcbUtilityDepositScan(): Promise<{
  scanned: number;
  credited: number;
  skipped: number;
  errors: string[];
}> {
  if (!isMcbUtilityDepositAutoEnabled()) {
    return { scanned: 0, credited: 0, skipped: 0, errors: ["deposit_auto_disabled"] };
  }

  const treasuryG = getMcbPiDepositPublicG();
  if (!treasuryG) {
    return { scanned: 0, credited: 0, skipped: 0, errors: ["missing_treasury_g"] };
  }

  const srv = server();
  const cursor = await getDepositCursor();
  let builder = srv
    .payments()
    .forAccount(treasuryG)
    .order("asc")
    .limit(100);
  if (cursor) builder = builder.cursor(cursor);

  const page = await builder.call();
  let scanned = 0;
  let credited = 0;
  let skipped = 0;
  const errors: string[] = [];

  for (const rec of page.records as HorizonPayment[]) {
    scanned += 1;
    if (rec.type !== "payment" || rec.to !== treasuryG) {
      skipped += 1;
      continue;
    }
    if (
      rec.asset_type === "native" ||
      rec.asset_code !== PI_MCB_ASSET_CODE ||
      rec.asset_issuer !== PI_MCB_TESTNET_ISSUER_G
    ) {
      skipped += 1;
      continue;
    }
    const amount = Number(rec.amount ?? 0);
    if (!Number.isFinite(amount) || amount <= 0) {
      skipped += 1;
      continue;
    }

    const userId = await resolveUserByPiWalletG(rec.from);
    if (!userId) {
      skipped += 1;
      continue;
    }

    const out = await creditMcbUtilityFromStellarDeposit({
      userId,
      sourceG: rec.from,
      destinationG: treasuryG,
      amountMcb: amount,
      stellarTxHash: rec.transaction_hash,
    });
    if (out.ok) {
      credited += 1;
    } else if (out.code === "mcb_deposit_duplicate") {
      skipped += 1;
    } else {
      errors.push(`${rec.transaction_hash.slice(0, 12)}:${out.code}`);
    }
  }

  const last = page.records[page.records.length - 1] as HorizonPayment | undefined;
  if (last?.id) {
    await setDepositCursor(last.id);
  }

  return { scanned, credited, skipped, errors };
}