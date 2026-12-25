#!/usr/bin/env node
/**
 * McB utility → Pi testnet payouts (local ops only — distributor secret never on VPS web).
 *
 *   npm run mcb-utility-withdraw -- list
 *   npm run mcb-utility-withdraw -- pay <withdrawal-uuid> [--dry-run]
 *   npm run mcb-utility-withdraw -- pay --next [--dry-run]
 *   npm run mcb-utility-withdraw -- mark-complete <uuid> <stellar-tx-hash>
 *   npm run mcb-utility-withdraw -- reject <uuid> "reason text"
 *
 * Requires DATABASE_URL + PI_MCB_* in .env (see pi-mcb-token).
 */
import fs from "node:fs";
import path from "node:path";
import StellarSDK from "@stellar/stellar-sdk";

function loadEnvFile(rel) {
  const abs = path.join(process.cwd(), rel);
  if (!fs.existsSync(abs)) return;
  for (const line of fs.readFileSync(abs, "utf8").split("\n")) {
    const m = line.match(/^([^#=]+)=(.*)$/);
    if (m) process.env[m[1].trim()] = m[2].trim().replace(/^["']|["']$/g, "");
  }
}

loadEnvFile(".env");
loadEnvFile("ops/vps/.env");
loadEnvFile(".env.render");

const NET = {
  testnet: {
    horizon: "https://api.testnet.minepi.com",
    passphrase: "Pi Testnet",
    label: "Pi Testnet",
  },
};

function env(name, optional = false) {
  let v = process.env[name]?.trim() ?? "";
  const hash = v.indexOf("#");
  if (hash > 0) v = v.slice(0, hash).trim();
  if (!v && !optional) {
    console.error(`Missing ${name}`);
    process.exit(1);
  }
  return v;
}

function distributorSecret() {
  const shared = env("PI_MCB_DISTRIBUTOR_SECRET", true);
  if (shared) return shared;
  return env("PI_MCB_DISTRIBUTOR_SECRET_TESTNET");
}

function netConfig() {
  const key = env("PI_MCB_NETWORK", true) || "testnet";
  if (key !== "testnet") {
    console.error(
      "McB utility withdrawals are Pi testnet only until mainnet tokens open. Set PI_MCB_NETWORK=testnet.",
    );
    process.exit(1);
  }
  return NET.testnet;
}

function assetFromIssuer(code, issuerPublic) {
  return new StellarSDK.Asset(code, issuerPublic);
}

async function baseFee(server) {
  const response = await server.ledgers().order("desc").limit(1).call();
  return response.records[0].base_fee_in_stroops;
}

async function accountHasAssetTrustline(server, accountId, asset) {
  try {
    const acc = await server.loadAccount(accountId);
    return acc.balances.some(
      (b) =>
        b.asset_type !== "native" &&
        b.asset_type !== "liquidity_pool_shares" &&
        b.asset_code === asset.getCode() &&
        b.asset_issuer === asset.getIssuer(),
    );
  } catch (e) {
    if (e?.response?.status === 404) return false;
    throw e;
  }
}

const { formatMcbUtilityAmount } = await import(
  "../src/lib/mcb-utility-config.ts"
);
const {
  MCB_UTILITY_WITHDRAW_STATUS,
  completeMcbUtilityWithdraw,
  getMcbUtilityWithdrawalById,
  listAdminMcbUtilityWithdrawals,
  rejectMcbUtilityWithdraw,
} = await import("../src/lib/mcb-utility-service.ts");

async function cmdList() {
  const rows = await listAdminMcbUtilityWithdrawals({
    status: MCB_UTILITY_WITHDRAW_STATUS.PENDING,
    limit: 50,
  });
  if (rows.length === 0) {
    console.log("No pending McB utility withdrawals.");
    return;
  }
  console.log(`Pending (${rows.length}):\n`);
  for (const r of rows) {
    console.log(
      `${r.id}  ${r.amountMcb} McB  → ${r.destinationG.slice(0, 12)}…  ${r.userEmail}  ${r.createdAt}`,
    );
  }
  console.log("\nPay: npm run mcb-utility-withdraw -- pay <id>");
}

async function resolvePayTarget(arg) {
  if (arg === "--next") {
    const rows = await listAdminMcbUtilityWithdrawals({
      status: MCB_UTILITY_WITHDRAW_STATUS.PENDING,
      limit: 1,
    });
    if (!rows[0]) {
      console.error("No pending withdrawal.");
      process.exit(1);
    }
    return rows[0].id;
  }
  return arg;
}

async function cmdPay(withdrawalId, dryRun) {
  const row = await getMcbUtilityWithdrawalById(withdrawalId);
  if (!row) {
    console.error("Withdrawal not found.");
    process.exit(1);
  }
  if (row.status !== MCB_UTILITY_WITHDRAW_STATUS.PENDING) {
    console.error(`Status is ${row.status}, not pending.`);
    process.exit(1);
  }

  const cfg = netConfig();
  const server = new StellarSDK.Horizon.Server(cfg.horizon);
  const code = env("PI_MCB_TOKEN_CODE", true) || "McB";
  const issuerKp = StellarSDK.Keypair.fromSecret(env("PI_MCB_ISSUER_SECRET"));
  const distributorKp = StellarSDK.Keypair.fromSecret(distributorSecret());
  const asset = assetFromIssuer(code, issuerKp.publicKey());
  const amount = formatMcbUtilityAmount(row.amountMcb);

  const trustOk = await accountHasAssetTrustline(server, row.destinationG, asset);
  console.log(`Pay ${amount} ${code} (${cfg.label})`);
  console.log(`  Withdrawal: ${row.id}`);
  console.log(`  Destination: ${row.destinationG}`);
  console.log(`  Trustline McB: ${trustOk ? "OK" : "MISSING — user must add McB in Pi Wallet"}`);

  let distributorBal = 0;
  const acc = await server.loadAccount(distributorKp.publicKey());
  for (const b of acc.balances) {
    if (b.asset_code === code && b.asset_issuer === issuerKp.publicKey()) {
      distributorBal = Number(b.balance);
    }
  }
  console.log(`  Distributor McB: ${distributorBal}`);

  if (!trustOk) process.exit(1);
  if (distributorBal + 1e-7 < Number(amount)) {
    console.error("Insufficient distributor McB. Top up or run mint.");
    process.exit(1);
  }

  if (dryRun) {
    console.log("\n--dry-run: no transaction submitted.");
    return;
  }

  const base = await baseFee(server);
  const distributorAccount = await server.loadAccount(distributorKp.publicKey());
  const payTx = new StellarSDK.TransactionBuilder(distributorAccount, {
    fee: base,
    networkPassphrase: cfg.passphrase,
    timebounds: await server.fetchTimebounds(90),
  })
    .addOperation(
      StellarSDK.Operation.payment({
        destination: row.destinationG,
        asset,
        amount,
      }),
    )
    .build();
  payTx.sign(distributorKp);
  const result = await server.submitTransaction(payTx);
  const txHash = result.hash;
  console.log(`Submitted ledger ${result.ledger}, hash ${txHash}`);

  const staffId = process.env.MCB_WITHDRAW_OPS_USER_ID?.trim() || null;
  const done = await completeMcbUtilityWithdraw({
    withdrawalId: row.id,
    txHash,
    staffUserId: staffId,
  });
  if (!done.ok) {
    console.error(
      `PAID ON-CHAIN but DB not updated (${done.code}). Mark manually:\n` +
        `  npm run mcb-utility-withdraw -- mark-complete ${row.id} ${txHash}`,
    );
    process.exit(2);
  }
  console.log("Withdrawal marked completed in database.");
}

async function cmdMarkComplete(withdrawalId, txHash) {
  const staffId = process.env.MCB_WITHDRAW_OPS_USER_ID?.trim() || null;
  const done = await completeMcbUtilityWithdraw({
    withdrawalId,
    txHash,
    staffUserId: staffId,
  });
  if (!done.ok) {
    console.error(done.code);
    process.exit(1);
  }
  console.log("OK");
}

async function cmdReject(withdrawalId, reason) {
  const staffId = process.env.MCB_WITHDRAW_OPS_USER_ID?.trim() || null;
  const done = await rejectMcbUtilityWithdraw({
    withdrawalId,
    reason,
    staffUserId: staffId,
  });
  if (!done.ok) {
    console.error(done.code);
    process.exit(1);
  }
  console.log("Rejected and McB recredited in-app.");
}

const argv = process.argv.slice(2);
const cmd = argv[0] || "help";
const dryRun = argv.includes("--dry-run");

if (cmd === "help") {
  console.log(`McB utility Pi testnet withdrawals (local CLI)

Commands:
  list
  pay <uuid> | pay --next [--dry-run]
  mark-complete <uuid> <stellarTxHash>
  reject <uuid> "reason"

Env: DATABASE_URL, PI_MCB_NETWORK=testnet, PI_MCB_ISSUER_SECRET, PI_MCB_DISTRIBUTOR_SECRET_TESTNET
Optional: MCB_WITHDRAW_OPS_USER_ID (staff uuid for audit)
`);
  process.exit(0);
}

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL missing");
  process.exit(1);
}

try {
  if (cmd === "list") {
    await cmdList();
  } else if (cmd === "pay") {
    const target = argv[1];
    if (!target) {
      console.error("Usage: pay <uuid> | pay --next");
      process.exit(1);
    }
    const id = await resolvePayTarget(target);
    await cmdPay(id, dryRun);
  } else if (cmd === "mark-complete") {
    const id = argv[1];
    const hash = argv[2];
    if (!id || !hash) {
      console.error("Usage: mark-complete <uuid> <hash>");
      process.exit(1);
    }
    await cmdMarkComplete(id, hash);
  } else if (cmd === "reject") {
    const id = argv[1];
    const reason = argv.slice(2).join(" ").trim();
    if (!id || reason.length < 3) {
      console.error('Usage: reject <uuid> "reason"');
      process.exit(1);
    }
    await cmdReject(id, reason);
  } else {
    console.error(`Unknown command: ${cmd}`);
    process.exit(1);
  }
} catch (err) {
  console.error(err?.response?.data?.extras ?? err?.message ?? err);
  process.exit(1);
}