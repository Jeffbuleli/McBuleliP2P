#!/usr/bin/env node
/**
 * McB on Pi (Stellar asset) — trustline, mint, home domain.
 * @see docs/mcb-pi-token-setup.md
 * @see https://github.com/pi-apps/pi-platform-docs/blob/master/tokens.md
 *
 * Secrets: PI_MCB_ISSUER_SECRET, PI_MCB_DISTRIBUTOR_SECRET in .env (never commit).
 */
import StellarSDK from "@stellar/stellar-sdk";
import { readFileSync, existsSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

function argvFlag(name) {
  return process.argv.includes(name);
}

const NET = {
  testnet: {
    horizon: "https://api.testnet.minepi.com",
    passphrase: "Pi Testnet",
    label: "Pi Testnet",
  },
  mainnet: {
    horizon: "https://api.mainnet.minepi.com",
    passphrase: "Pi Network",
    label: "Pi Mainnet",
  },
};

function env(name, optional = false) {
  let v = process.env[name]?.trim() ?? "";
  const hash = v.indexOf("#");
  if (hash > 0) v = v.slice(0, hash).trim();
  if (!v && !optional) {
    console.error(`Missing ${name} (set in .env, do not paste secrets in chat).`);
    process.exit(1);
  }
  return v;
}

function issuerSecret() {
  const net = env("PI_MCB_NETWORK", true) || "testnet";
  if (net === "mainnet") {
    const main = env("PI_MCB_ISSUER_SECRET_MAINNET", true);
    if (main) return main;
  }
  return env("PI_MCB_ISSUER_SECRET");
}

function distributorSecret() {
  const net = env("PI_MCB_NETWORK", true) || "testnet";
  const shared = env("PI_MCB_DISTRIBUTOR_SECRET", true);
  if (shared) return shared;
  if (net === "testnet") return env("PI_MCB_DISTRIBUTOR_SECRET_TESTNET");
  if (net === "mainnet") return env("PI_MCB_DISTRIBUTOR_SECRET_MAINNET");
  console.error(
    "Set PI_MCB_DISTRIBUTOR_SECRET or PI_MCB_DISTRIBUTOR_SECRET_TESTNET / _MAINNET.",
  );
  process.exit(1);
}

function netConfig() {
  const key = env("PI_MCB_NETWORK", true) || "testnet";
  const cfg = NET[key];
  if (!cfg) {
    console.error(`PI_MCB_NETWORK must be testnet or mainnet, got: ${key}`);
    process.exit(1);
  }
  return cfg;
}

function assetFromIssuer(code, issuerPublic) {
  if (!/^[A-Za-z0-9]{1,12}$/.test(code)) {
    console.error("PI_MCB_TOKEN_CODE must be alphanumeric, max 12 chars (case-sensitive).");
    process.exit(1);
  }
  return new StellarSDK.Asset(code, issuerPublic);
}

async function baseFee(server) {
  const response = await server.ledgers().order("desc").limit(1).call();
  return response.records[0].base_fee_in_stroops;
}

async function cmdStatus() {
  const cfg = netConfig();
  const server = new StellarSDK.Horizon.Server(cfg.horizon);
  const code = env("PI_MCB_TOKEN_CODE", true) || "McB";
  const { issuerKp, distributorKp } = loadIssuerDistributorPair();
  const asset = assetFromIssuer(code, issuerKp.publicKey());
  const homeDomain = env("PI_MCB_HOME_DOMAIN", true) || "mcbuleli.com";

  console.log(`Network: ${cfg.label}`);
  console.log(`Token: ${code} issued by ${issuerKp.publicKey()}`);
  console.log(`Distributor: ${distributorKp.publicKey()}`);
  console.log(`Home domain (target): ${homeDomain}`);

  for (const [label, pk] of [
    ["Issuer", issuerKp.publicKey()],
    ["Distributor", distributorKp.publicKey()],
  ]) {
    try {
      const acc = await server.loadAccount(pk);
      console.log(`\n${label} balances:`);
      for (const b of acc.balances) {
        if (b.asset_type === "native") {
          console.log(`  native (π): ${b.balance}`);
        } else if (b.asset_code === code && b.asset_issuer === issuerKp.publicKey()) {
          console.log(`  ${b.asset_code}: ${b.balance}`);
        }
      }
      if (label === "Issuer" && acc.home_domain) {
        console.log(`  home_domain on-chain: ${acc.home_domain}`);
      }
    } catch (e) {
      console.log(`\n${label}: account not found or not funded — activate wallet on ${cfg.label}.`);
    }
  }

  try {
    const res = await server.assets().forCode(code).forIssuer(issuerKp.publicKey()).call();
    const rec = res.records[0];
    if (rec) {
      console.log("\nAsset (Horizon):");
      console.log(`  toml href: ${rec._links?.toml?.href || "(empty — set home domain + pi.toml)"}`);
    }
  } catch {
    /* asset may not exist yet */
  }
}

async function cmdMarket() {
  const cfg = netConfig();
  const server = new StellarSDK.Horizon.Server(cfg.horizon);
  const code = env("PI_MCB_TOKEN_CODE", true) || "McB";
  const { issuerKp, distributorKp } = loadIssuerDistributorPair();
  const issuer = issuerKp.publicKey();
  const distributor = distributorKp.publicKey();
  const nativeLabel = cfg.label.includes("Test") ? "Test-π" : "π";

  const assetRes = await server.assets().forCode(code).forIssuer(issuer).call();
  const rec = assetRes.records[0];
  if (!rec) {
    console.error("Asset not found on Horizon — mint first.");
    process.exit(1);
  }

  const totalOnTrustlines = Number(rec.balances?.authorized || 0);
  const inPools = Number(rec.liquidity_pools_amount || 0);
  const numPools = rec.num_liquidity_pools ?? 0;
  const numAccounts = rec.accounts?.authorized ?? 0;

  let distMcB = 0;
  let distNative = 0;
  let issuerNative = 0;
  try {
    const distAcc = await server.loadAccount(distributor);
    for (const b of distAcc.balances) {
      if (b.asset_type === "native") distNative = Number(b.balance);
      else if (b.asset_code === code && b.asset_issuer === issuer) distMcB = Number(b.balance);
    }
  } catch {
    console.warn("Distributor account not loaded.");
  }
  try {
    const issAcc = await server.loadAccount(issuer);
    for (const b of issAcc.balances) {
      if (b.asset_type === "native") issuerNative = Number(b.balance);
    }
  } catch {
    /* issuer */
  }

  const outsideTreasury = Math.max(0, totalOnTrustlines - distMcB);

  let bestBid = null;
  let bestAsk = null;
  try {
    const obSellMcB = await server
      .orderbook(new StellarSDK.Asset(code, issuer), StellarSDK.Asset.native())
      .call();
    if (obSellMcB.bids?.length) {
      bestBid = { price: Number(obSellMcB.bids[0].price), amount: Number(obSellMcB.bids[0].amount) };
    }
    if (obSellMcB.asks?.length) {
      bestAsk = { price: Number(obSellMcB.asks[0].price), amount: Number(obSellMcB.asks[0].amount) };
    }
  } catch {
    /* empty book */
  }

  let tradeCount = 0;
  try {
    const trades = await server
      .trades()
      .forBaseAsset(new StellarSDK.Asset(code, issuer))
      .forCounterAsset(StellarSDK.Asset.native())
      .order("desc")
      .limit(1)
      .call();
    tradeCount = trades.records?.length ?? 0;
  } catch {
    /* */
  }

  const fmt = (n, d = 7) => (Number.isFinite(n) ? n.toFixed(d) : "—");

  console.log(`McB market snapshot — ${cfg.label}`);
  console.log(`Issuer: ${issuer}`);
  console.log(`Distributor (treasury ops): ${distributor}`);
  console.log("");

  console.log("Supply (Horizon / Stellar)");
  console.log(`  Total McB on trustlines (authorized): ${fmt(totalOnTrustlines)}`);
  console.log(`  McB in liquidity pools (asset aggregate): ${fmt(inPools)}`);
  console.log(`  Trustlines with McB: ${numAccounts}`);
  console.log(`  McB outside distributor (≈ « wallets »): ${fmt(outsideTreasury)}`);
  console.log(`  McB on distributor (réserve / trésorerie): ${fmt(distMcB)}`);
  console.log("");

  console.log("Réserves opérationnelles (comptes projet)");
  console.log(`  Distributor — McB: ${fmt(distMcB)} | ${nativeLabel}: ${fmt(distNative)}`);
  console.log(`  Issuer — McB: 0 (émission) | ${nativeLabel}: ${fmt(issuerNative)} (frais)`);
  console.log("");

  console.log("Pools de liquidité McB / " + nativeLabel);
  console.log(`  Nombre de pools: ${numPools}`);
  const { poolId } = mcbNativePoolAssets(code, issuer);
  if (numPools === 0) {
    console.log(`  Réserve McB en LP: 0 | Réserve ${nativeLabel} en LP: 0`);
  } else {
    try {
      const pool = await server.liquidityPools().liquidityPoolId(poolId).call();
      let nativeInPool = 0;
      let mcbInPool = 0;
      for (const r of pool.reserves) {
        if (r.asset === "native") nativeInPool = Number(r.amount);
        else if (String(r.asset).startsWith(`${code}:`)) mcbInPool = Number(r.amount);
      }
      console.log(`  Pool ${poolId.slice(0, 8)}…`);
      console.log(`  Réserve ${nativeLabel} en LP: ${fmt(nativeInPool)}  ← colonne « Liquidity » Pi Wallet (testnet)`);
      console.log(`  Réserve McB en LP: ${fmt(mcbInPool)}`);
    } catch {
      console.log("  (Détail: Horizon liquidity_pools endpoint)");
    }
  }
  console.log("");

  console.log("Marché & capitalisation (indicatif)");
  console.log(`  Derniers trades enregistrés (échantillon): ${tradeCount > 0 ? "oui" : "aucun"}`);
  if (bestBid) {
    console.log(`  Meilleure offre d’achat (π/McB): ${bestBid.price} (${fmt(bestBid.amount)} McB au carnet)`);
  } else console.log("  Meilleure offre d’achat: —");
  if (bestAsk) {
    console.log(`  Meilleure offre de vente (π/McB): ${bestAsk.price} (${fmt(bestAsk.amount)} McB au carnet)`);
  } else console.log("  Meilleure offre de vente: —");

  const refPrice = bestBid && bestAsk ? (bestBid.price + bestAsk.price) / 2 : bestBid?.price ?? bestAsk?.price;
  if (refPrice && refPrice > 0) {
    const capTotal = totalOnTrustlines * refPrice;
    const capExTreasury = outsideTreasury * refPrice;
    console.log(`  Prix de référence (carnet, non LP): ~${refPrice} ${nativeLabel}/McB`);
    console.log(`  Cap. « fully diluted » trustlines × prix: ~${fmt(capTotal, 4)} ${nativeLabel}`);
    console.log(`  Cap. hors trésorerie distributor × prix: ~${fmt(capExTreasury, 4)} ${nativeLabel}`);
  } else {
    console.log(`  Prix / cap. boursière: non définis (pas de LP + pas de prix fiable)`);
  }
  console.log("");
  console.log("Pi Wallet (UI)");
  console.log("  « Pièces en circulation » / cap. affichées: souvent 0 sans Launchpad ou LP seed — normal en testnet pré-marché.");
  console.log("  Alignement Launchpad TGE: voir docs/mcb-pi-launchpad-q1-2027.md");
}

function loadIssuerDistributorPair() {
  const issuerKp = StellarSDK.Keypair.fromSecret(issuerSecret());
  const distributorKp = StellarSDK.Keypair.fromSecret(distributorSecret());
  if (issuerKp.publicKey() === distributorKp.publicKey()) {
    console.error(
      "Issuer and Distributor must be two different Pi wallets (two different S… secrets).\n" +
        "Create a second wallet in Pi Wallet, activate it on the same network, and set PI_MCB_DISTRIBUTOR_SECRET to that wallet only.",
    );
    process.exit(1);
  }
  return { issuerKp, distributorKp };
}

async function distributorHasTrustline(server, distributorPublic, asset) {
  const acc = await server.loadAccount(distributorPublic);
  return acc.balances.some(
    (b) =>
      b.asset_type !== "native" &&
      b.asset_type !== "liquidity_pool_shares" &&
      b.asset_code === asset.getCode() &&
      b.asset_issuer === asset.getIssuer(),
  );
}

async function ensureMcBTrustline(cfg, server, distributorKp, asset) {
  if (await distributorHasTrustline(server, distributorKp.publicKey(), asset)) {
    console.log("Distributor trustline already exists for McB.");
    return;
  }
  const distributorAccount = await server.loadAccount(distributorKp.publicKey());
  const base = await baseFee(server);
  const trustTx = new StellarSDK.TransactionBuilder(distributorAccount, {
    fee: base,
    networkPassphrase: cfg.passphrase,
    timebounds: await server.fetchTimebounds(90),
  })
    .addOperation(StellarSDK.Operation.changeTrust({ asset, limit: undefined }))
    .build();
  trustTx.sign(distributorKp);
  try {
    await server.submitTransaction(trustTx);
    console.log("Trustline established — token registered on-chain.");
  } catch (err) {
    const detail = err?.response?.data?.extras?.result_codes ?? err?.response?.data;
    const invalidTrust =
      String(detail).includes("change_trust") ||
      String(err?.response?.data?.detail).includes("change_trust");
    if (cfg.passphrase === "Pi Network" || invalidTrust) {
      console.error(
        "Pi Mainnet: changeTrust via API refused. On the DISTRIBUTOR wallet in Pi Wallet (mainnet):\n" +
          `  Tokens → add McB, issuer ${asset.getIssuer()}\n` +
          "Then rerun: npm run pi-mcb-token -- mint",
      );
      process.exit(1);
    }
    throw err;
  }
}

async function cmdMint() {
  const cfg = netConfig();
  const server = new StellarSDK.Horizon.Server(cfg.horizon);
  const code = env("PI_MCB_TOKEN_CODE", true) || "McB";
  const amount = env("PI_MCB_MINT_AMOUNT", true) || "1000000";
  const { issuerKp, distributorKp } = loadIssuerDistributorPair();
  const asset = assetFromIssuer(code, issuerKp.publicKey());
  const base = await baseFee(server);

  await ensureMcBTrustline(cfg, server, distributorKp, asset);

  const issuerAccount = await server.loadAccount(issuerKp.publicKey());
  const payTx = new StellarSDK.TransactionBuilder(issuerAccount, {
    fee: base,
    networkPassphrase: cfg.passphrase,
    timebounds: await server.fetchTimebounds(90),
  })
    .addOperation(
      StellarSDK.Operation.payment({
        destination: distributorKp.publicKey(),
        asset,
        amount,
      }),
    )
    .build();
  payTx.sign(issuerKp);
  await server.submitTransaction(payTx);
  console.log(`Minted ${amount} ${code} to distributor.`);
}

/** Default 1B buckets — docs/mcb-pi-mainnet-supply.md */
const MAINNET_SPLIT_DEFAULTS = [
  { label: "team_vesting", amount: "200000000", env: "PI_MCB_SPLIT_TEAM_G" },
  { label: "foundation", amount: "100000000", env: "PI_MCB_SPLIT_FOUNDATION_G" },
  { label: "treasury_earn_A", amount: "400000000", env: "PI_MCB_SPLIT_TREASURY_EARN_G" },
  { label: "launchpad_lp_B", amount: "100000000", env: "PI_MCB_SPLIT_LAUNCHPAD_LP_G" },
  { label: "builders_C", amount: "80000000", env: "PI_MCB_SPLIT_BUILDERS_G" },
  { label: "sinks_D", amount: "70000000", env: "PI_MCB_SPLIT_SINKS_G" },
  { label: "ops_E", amount: "30000000", env: "PI_MCB_SPLIT_OPS_G" },
  { label: "reserve_eco_F", amount: "20000000", env: "PI_MCB_SPLIT_RESERVE_G" },
];

function loadSplitPayments() {
  const file =
    env("PI_MCB_SPLIT_FILE", true) || join(REPO_ROOT, "content/pi-token/mainnet-split.json");
  if (existsSync(file)) {
    let raw;
    try {
      raw = JSON.parse(readFileSync(file, "utf8"));
    } catch (e) {
      console.error(`Invalid JSON in ${file}: ${e.message}`);
      process.exit(1);
    }
    const list = raw.payments ?? raw;
    if (!Array.isArray(list) || !list.length) {
      console.error(`${file}: expected payments[] array`);
      process.exit(1);
    }
    return list.map((p, i) => {
      const destination = String(p.destination ?? "").trim();
      const amount = String(p.amount ?? "").trim();
      const label = String(p.label ?? `line_${i + 1}`);
      if (!/^G[A-Z2-7]{55}$/.test(destination)) {
        console.error(`Invalid destination for ${label} in ${file}`);
        process.exit(1);
      }
      if (!/^\d+(\.\d+)?$/.test(amount) || Number(amount) <= 0) {
        console.error(`Invalid amount for ${label}`);
        process.exit(1);
      }
      return { label, destination, amount };
    });
  }

  const fromEnv = [];
  for (const row of MAINNET_SPLIT_DEFAULTS) {
    const destination = env(row.env, true);
    if (!destination) {
      console.error(`Missing ${row.env} (or use PI_MCB_SPLIT_FILE).`);
      process.exit(1);
    }
    if (!/^G[A-Z2-7]{55}$/.test(destination)) {
      console.error(`Invalid ${row.env}`);
      process.exit(1);
    }
    fromEnv.push({ label: row.label, destination, amount: row.amount });
  }
  return fromEnv;

  console.error(
    "mint-split: set PI_MCB_SPLIT_FILE (see content/pi-token/mainnet-split.example.json) " +
      "or PI_MCB_SPLIT_*_G env vars per docs/mcb-pi-mainnet-supply.md",
  );
  process.exit(1);
}

function sumAmounts(payments) {
  return payments.reduce((s, p) => s + Number(p.amount), 0);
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

async function cmdMintSplit() {
  const dryRun = argvFlag("--dry-run");
  const cfg = netConfig();
  const net = env("PI_MCB_NETWORK", true) || "testnet";
  if (net !== "mainnet" && !argvFlag("--allow-testnet")) {
    console.error(
      "mint-split targets mainnet 1B buckets. Use --allow-testnet only for a tiny test file on testnet.",
    );
    process.exit(1);
  }

  const payments = loadSplitPayments();
  const total = sumAmounts(payments);
  const expected =
    env("PI_MCB_MINT_AMOUNT", true) || (net === "mainnet" ? "1000000000" : "1000000");

  const code = env("PI_MCB_TOKEN_CODE", true) || "McB";
  const { issuerKp, distributorKp } = loadIssuerDistributorPair();
  const asset = assetFromIssuer(code, issuerKp.publicKey());
  const server = new StellarSDK.Horizon.Server(cfg.horizon);

  console.log(`mint-split — ${cfg.label} — ${payments.length} payments`);
  console.log(`  Sum McB: ${total} (expected mint supply: ${expected})`);
  if (Math.abs(total - Number(expected)) > 0.0000001 && net === "mainnet") {
    console.error("WARN: split sum != PI_MCB_MINT_AMOUNT — fix before mainnet.");
    if (!dryRun) process.exit(1);
  }

  let distributorBal = 0;
  try {
    const acc = await server.loadAccount(distributorKp.publicKey());
    for (const b of acc.balances) {
      if (b.asset_code === code && b.asset_issuer === issuerKp.publicKey()) {
        distributorBal = Number(b.balance);
      }
    }
  } catch {
    /* */
  }
  console.log(`  Distributor ${distributorKp.publicKey()} McB balance: ${distributorBal}`);

  for (const p of payments) {
    const ok = await accountHasAssetTrustline(server, p.destination, asset);
    const mark = ok ? "trustline OK" : "MISSING trustline — activate McB on wallet first";
    console.log(`  · ${p.label}: ${p.amount} McB → ${p.destination.slice(0, 8)}… (${mark})`);
    if (!ok && !dryRun) {
      console.error(`Abort: ${p.label} needs trustline before payment.`);
      process.exit(1);
    }
  }

  if (dryRun) {
    console.log("\nDry run only — rerun without --dry-run to submit.");
    return;
  }

  if (distributorBal + 1e-7 < total) {
    console.error(`Distributor holds ${distributorBal} McB but split needs ${total}. Run mint first.`);
    process.exit(1);
  }

  const base = await baseFee(server);
  const fee = String(Number(base) * Math.max(10, payments.length + 3));
  const distributorAccount = await server.loadAccount(distributorKp.publicKey());
  let builder = new StellarSDK.TransactionBuilder(distributorAccount, {
    fee,
    networkPassphrase: cfg.passphrase,
    timebounds: await server.fetchTimebounds(120),
  });
  for (const p of payments) {
    builder = builder.addOperation(
      StellarSDK.Operation.payment({
        destination: p.destination,
        asset,
        amount: p.amount,
      }),
    );
  }
  const tx = builder.build();
  tx.sign(distributorKp);
  const result = await server.submitTransaction(tx);
  console.log(`Submitted ledger ${result.ledger}. Remaining distributor McB ≈ ${(distributorBal - total).toFixed(7)}`);
}

/**
 * Irreversible: issuer master key can no longer sign (no further mint / setOptions).
 * Run after mint, split, set-home-domain. Requires PI_MCB_ISSUER_FREEZE_CONFIRM=yes
 */
async function cmdFreezeIssuer() {
  const confirm = env("PI_MCB_ISSUER_FREEZE_CONFIRM", true);
  if (confirm !== "yes") {
    console.error(
      "freeze-issuer is irreversible on this issuer account.\n" +
        "Order: mint → mint-split → set-home-domain → freeze-issuer\n" +
        "Set PI_MCB_ISSUER_FREEZE_CONFIRM=yes to proceed.",
    );
    process.exit(1);
  }
  if (argvFlag("--dry-run")) {
    console.log("Would set issuer masterWeight=0 (account cannot sign new txs after this).");
    const { issuerKp } = loadIssuerDistributorPair();
    console.log(`  Issuer: ${issuerKp.publicKey()}`);
    return;
  }

  const cfg = netConfig();
  const server = new StellarSDK.Horizon.Server(cfg.horizon);
  const { issuerKp } = loadIssuerDistributorPair();
  const base = await baseFee(server);
  const issuerAccount = await server.loadAccount(issuerKp.publicKey());

  const tx = new StellarSDK.TransactionBuilder(issuerAccount, {
    fee: base,
    networkPassphrase: cfg.passphrase,
    timebounds: await server.fetchTimebounds(90),
  })
    .addOperation(
      StellarSDK.Operation.setOptions({
        masterWeight: 0,
        lowThreshold: 0,
        medThreshold: 0,
        highThreshold: 0,
      }),
    )
    .build();
  tx.sign(issuerKp);
  await server.submitTransaction(tx);
  console.log(`Issuer ${issuerKp.publicKey()} frozen (master weight 0). No further mint from this key.`);
  console.log("home_domain and asset history remain on-chain.");
}

function liquidityPoolIdHex(poolShareAsset) {
  return StellarSDK.getLiquidityPoolId(
    "constant_product",
    poolShareAsset.getLiquidityPoolParameters(),
  ).toString("hex");
}

/** McB + native (Test-π) — lexicographic order required by protocol (native < McB). */
function mcbNativePoolAssets(code, issuerPublic) {
  const mcb = assetFromIssuer(code, issuerPublic);
  const native = StellarSDK.Asset.native();
  if (StellarSDK.Asset.compare(native, mcb) >= 0) {
    console.error("Unexpected asset order for McB/native pool.");
    process.exit(1);
  }
  const poolShareAsset = new StellarSDK.LiquidityPoolAsset(
    native,
    mcb,
    StellarSDK.LiquidityPoolFeeV18,
  );
  return { native, mcb, poolShareAsset, poolId: liquidityPoolIdHex(poolShareAsset) };
}

function hasPoolShareTrustline(account, poolIdHex) {
  return account.balances.some(
    (b) => b.asset_type === "liquidity_pool_shares" && b.liquidity_pool_id === poolIdHex,
  );
}

/**
 * Seed McB/Test-π pool from distributor (CLI) when Pi Wallet UI blocks input.
 * Env: PI_MCB_LP_MCB_AMOUNT (default 10000), PI_MCB_LP_NATIVE_AMOUNT (default 10).
 */
async function cmdCreatePool() {
  const cfg = netConfig();
  const server = new StellarSDK.Horizon.Server(cfg.horizon);
  const code = env("PI_MCB_TOKEN_CODE", true) || "McB";
  const mcbAmount = env("PI_MCB_LP_MCB_AMOUNT", true) || "10000";
  const nativeAmount = env("PI_MCB_LP_NATIVE_AMOUNT", true) || "10";
  const { distributorKp, issuerKp } = loadIssuerDistributorPair();
  const { native, mcb, poolShareAsset, poolId } = mcbNativePoolAssets(code, issuerKp.publicKey());
  const nativeLabel = cfg.label.includes("Test") ? "Test-π" : "π";

  const assetRes = await server.assets().forCode(code).forIssuer(issuerKp.publicKey()).call();
  const pools = assetRes.records[0]?.num_liquidity_pools ?? 0;
  if (pools > 0) {
    console.log(`Pool already exists (num_liquidity_pools=${pools}). poolId=${poolId}`);
    console.log("Add liquidity: npm run pi-mcb-token -- add-liquidity");
    return;
  }

  const distPk = distributorKp.publicKey();
  let account = await server.loadAccount(distPk);
  const base = await baseFee(server);
  const timebounds = await server.fetchTimebounds(120);

  const builder = new StellarSDK.TransactionBuilder(account, {
    fee: base,
    networkPassphrase: cfg.passphrase,
    timebounds,
  });

  if (!hasPoolShareTrustline(account, poolId)) {
    builder.addOperation(
      StellarSDK.Operation.changeTrust({
        asset: poolShareAsset,
        limit: "922337203685.4775807",
      }),
    );
  }

  const maxA = nativeAmount;
  const maxB = mcbAmount;
  const exactPrice = Number(maxA) / Number(maxB);
  const minPrice = (exactPrice * 0.9).toFixed(7);
  const maxPrice = (exactPrice * 1.1).toFixed(7);

  builder.addOperation(
    StellarSDK.Operation.liquidityPoolDeposit({
      liquidityPoolId: poolId,
      maxAmountA: maxA,
      maxAmountB: maxB,
      minPrice,
      maxPrice,
    }),
  );

  const tx = builder.build();
  tx.sign(distributorKp);
  const result = await server.submitTransaction(tx);
  console.log(`Liquidity pool created — poolId=${poolId}`);
  console.log(`Deposited up to ${maxB} ${code} + ${maxA} ${nativeLabel} (ratio ~${exactPrice} ${nativeLabel}/${code})`);
  console.log(`Horizon: ${cfg.horizon}/liquidity_pools/${poolId}`);
  console.log(`Tx: ${result.hash}`);
}

/** Add Test-π (+ McB proportionnel) to existing McB/native pool (distributor). */
async function cmdAddLiquidity() {
  const cfg = netConfig();
  const server = new StellarSDK.Horizon.Server(cfg.horizon);
  const code = env("PI_MCB_TOKEN_CODE", true) || "McB";
  const addNative = env("PI_MCB_LP_ADD_NATIVE", true) || "100";
  const { distributorKp, issuerKp } = loadIssuerDistributorPair();
  const { poolShareAsset, poolId } = mcbNativePoolAssets(code, issuerKp.publicKey());
  const nativeLabel = cfg.label.includes("Test") ? "Test-π" : "π";

  const pool = await server.liquidityPools().liquidityPoolId(poolId).call();
  let nativeRes = 0;
  let mcbRes = 0;
  for (const r of pool.reserves) {
    if (r.asset === "native") nativeRes = Number(r.amount);
    else if (String(r.asset).startsWith(`${code}:`)) mcbRes = Number(r.amount);
  }
  if (!nativeRes || !mcbRes) {
    console.error("Pool reserves missing — run create-pool first.");
    process.exit(1);
  }
  const addMcB = ((Number(addNative) * mcbRes) / nativeRes).toFixed(7);

  const distPk = distributorKp.publicKey();
  let account = await server.loadAccount(distPk);
  const base = await baseFee(server);
  const builder = new StellarSDK.TransactionBuilder(account, {
    fee: base,
    networkPassphrase: cfg.passphrase,
    timebounds: await server.fetchTimebounds(120),
  });
  if (!hasPoolShareTrustline(account, poolId)) {
    builder.addOperation(
      StellarSDK.Operation.changeTrust({
        asset: poolShareAsset,
        limit: "922337203685.4775807",
      }),
    );
  }
  const exactPrice = Number(addNative) / Number(addMcB);
  const minPrice = (exactPrice * 0.9).toFixed(7);
  const maxPrice = (exactPrice * 1.1).toFixed(7);
  builder.addOperation(
    StellarSDK.Operation.liquidityPoolDeposit({
      liquidityPoolId: poolId,
      maxAmountA: addNative,
      maxAmountB: addMcB,
      minPrice,
      maxPrice,
    }),
  );
  const tx = builder.build();
  tx.sign(distributorKp);
  const result = await server.submitTransaction(tx);
  console.log(`Added ~${addNative} ${nativeLabel} + ~${addMcB} ${code} to pool ${poolId}`);
  console.log(`Tx: ${result.hash}`);
}

/** Diagnose Pi Wallet pool UI vs Horizon (global pool vs your LP shares). */
async function cmdPoolAudit() {
  const cfg = netConfig();
  const server = new StellarSDK.Horizon.Server(cfg.horizon);
  const code = env("PI_MCB_TOKEN_CODE", true) || "McB";
  const { issuerKp, distributorKp } = loadIssuerDistributorPair();
  const issuer = issuerKp.publicKey();
  const { poolId } = mcbNativePoolAssets(code, issuer);
  const nativeLabel = cfg.label.includes("Test") ? "Test-π" : "π";
  const tomlPool = env("PI_MCB_LP_POOL_ID", true) || "7e161bff09e76b3f0dd66d96a83fa06a9dee26cb5dd02462b899371b73d43a51";

  const assetRes = await server.assets().forCode(code).forIssuer(issuer).call();
  const rec = assetRes.records[0];
  const pool = await server.liquidityPools().liquidityPoolId(poolId).call();
  let nativeInPool = 0;
  let mcbInPool = 0;
  for (const r of pool.reserves) {
    if (r.asset === "native") nativeInPool = Number(r.amount);
    else if (String(r.asset).startsWith(`${code}:`)) mcbInPool = Number(r.amount);
  }
  const impliedPrice = mcbInPool > 0 ? nativeInPool / mcbInPool : 0;

  console.log("McB pool audit — Pi Wallet vs Horizon");
  console.log(`Pool ID (canonical): ${poolId}`);
  console.log(`PI_MCB_LP_POOL_ID / pi.toml: ${tomlPool}`);
  console.log(
    tomlPool === poolId ? "  pi.toml pool id: OK" : "  WARN: pi.toml pool id mismatch",
  );
  console.log("");
  console.log("Global pool (Horizon) — source Prix / cap. Marché");
  console.log(`  ${nativeLabel} in pool: ${nativeInPool}`);
  console.log(`  McB in pool: ${mcbInPool}`);
  console.log(`  Implied price: ~${impliedPrice.toFixed(4)} ${nativeLabel}/McB`);
  console.log(`  LP share accounts (total_trustlines): ${pool.total_trustlines}`);
  console.log(
    `  Asset aggregate: num_pools=${rec?.num_liquidity_pools} lp_McB=${rec?.liquidity_pools_amount}`,
  );
  console.log("");

  for (const [label, kp] of [
    ["Distributor", distributorKp],
    ["Issuer", issuerKp],
  ]) {
    let shares = 0;
    try {
      const acc = await server.loadAccount(kp.publicKey());
      for (const b of acc.balances) {
        if (b.asset_type === "liquidity_pool_shares" && b.liquidity_pool_id === poolId) {
          shares = Number(b.balance);
        }
      }
    } catch {
      /* */
    }
    console.log(`${label} wallet — your LP shares in this pool: ${shares || 0}`);
  }
  console.log("");
  console.log("Pi Wallet UI (important)");
  console.log(
    "  · Section « POOL DE LIQUIDITÉS » sur la fiche McB = souvent TA liquidité déposée, pas le pool global.",
  );
  console.log(
    "  · Si tu n’as pas cliqué « Ajouter des liquidités », 0 / 0 est normal malgré prix ~11 Test-π.",
  );
  console.log(
    `  · Liste « Manage Tokens » — Liquidity = ~${nativeInPool} ${nativeLabel} global (si index Pi à jour, pas N/A).`,
  );
  console.log("  · Vérifier: Tokens → More Liquidity Pools → chercher McB / Test-π.");
  console.log("");
  console.log("Activité récente (swaps appauvrissent le côté McB du pool — achats = McB sort du pool)");
  try {
    const ops = await server
      .operations()
      .forLiquidityPool(poolId)
      .order("desc")
      .limit(3)
      .call();
    for (const op of ops.records) {
      console.log(`  · ${op.type} ledger ${op.created_at}`);
    }
    if (!ops.records.length) console.log("  (no recent ops in sample)");
  } catch {
    console.log("  (ops sample unavailable)");
  }
}

function readRepoPiTomlRaw() {
  const p = join(REPO_ROOT, "content/pi-token/pi.toml");
  if (!existsSync(p)) return "";
  return readFileSync(p, "utf8");
}

function tomlQuotedField(raw, key) {
  const m = raw.match(new RegExp(`^${key}\\s*=\\s*"([^"]*)"`, "m"));
  return m?.[1] ?? null;
}

function tomlBareField(raw, key) {
  const m = raw.match(new RegExp(`^${key}\\s*=\\s*(\\S+)`, "m"));
  return m?.[1] ?? null;
}

/** Launchpad + DEX + AMM readiness (testnet now, mainnet checklist). @see docs/mcb-pi-launchpad-dex-alignment.md */
async function cmdLaunchpadAlign() {
  const net = env("PI_MCB_NETWORK", true) || "testnet";
  const minNative = Number(env("PI_MCB_LP_ALIGN_MIN_NATIVE", true) || "5000");
  const targetNative = Number(env("PI_MCB_LP_ALIGN_TARGET_NATIVE", true) || "25000");
  const sliceBenchmarkNative = 25_280_000;
  const fails = [];
  const warns = [];
  const pass = (msg) => console.log(`  OK  ${msg}`);
  const warn = (msg) => {
    warns.push(msg);
    console.log(`  WARN ${msg}`);
  };
  const fail = (msg) => {
    fails.push(msg);
    console.log(`  FAIL ${msg}`);
  };

  console.log("McB Launchpad / DEX / AMM alignment");
  console.log(`Network: ${net} · doc: docs/mcb-pi-launchpad-dex-alignment.md`);
  console.log("");

  const rawToml = readRepoPiTomlRaw();
  const issuerToml = rawToml ? tomlQuotedField(rawToml, "issuer") : null;
  if (!rawToml.trim()) {
    fail("content/pi-token/pi.toml missing");
  } else {
    console.log("1) pi.toml (repo + Pi DEX fields)");
    for (const key of ["VERSION", "ORG_NAME", "ORG_URL", "ORG_LOGO", "ORG_DESCRIPTION", "ORG_OFFICIAL_EMAIL"]) {
      if (!tomlQuotedField(rawToml, key)) fail(`pi.toml missing ${key}`);
      else pass(`${key}`);
    }
    const codeToml = tomlQuotedField(rawToml, "code");
    for (const [key, v] of [
      ["code", codeToml],
      ["issuer", issuerToml],
      ["name", tomlQuotedField(rawToml, "name")],
      ["desc", tomlQuotedField(rawToml, "desc")],
      ["image", tomlQuotedField(rawToml, "image")],
    ]) {
      if (!v) fail(`[[CURRENCIES]] missing ${key}`);
      else pass(`CURRENCIES.${key}`);
    }
    if (tomlBareField(rawToml, "is_asset_anchored") !== "false") {
      fail('is_asset_anchored must be false (no anchor_asset_type=native)');
    } else pass("is_asset_anchored=false");
    if (tomlBareField(rawToml, "is_unlimited") !== "false") warn("is_unlimited should be false for fixed supply");
    else pass("is_unlimited=false");
    const status = tomlBareField(rawToml, "status");
    if (net === "testnet" && status !== "test") warn(`status=${status} (expected test on testnet)`);
    else if (net === "mainnet" && status !== "live") fail(`status=${status} (expected live on mainnet)`);
    else pass(`status=${status}`);
    const poolKey = net === "testnet" ? "PI_LIQUIDITY_POOL_TESTNET" : "PI_LIQUIDITY_POOL_MAINNET";
    const poolInToml = tomlQuotedField(rawToml, poolKey);
    if (!poolInToml) warn(`${poolKey} not set in pi.toml (Pi index may lag)`);
    else pass(`${poolKey}=${poolInToml.slice(0, 12)}…`);
    const home = env("PI_MCB_HOME_DOMAIN", true) || "mcbuleli.com";
    console.log(`  → deploy: https://${home}/.well-known/pi.toml (text/plain)`);
    console.log("");
  }

  let issuerPublic = issuerToml;
  try {
    issuerPublic = StellarSDK.Keypair.fromSecret(issuerSecret()).publicKey();
    if (issuerToml && issuerToml !== issuerPublic) {
      fail(`pi.toml issuer ${issuerToml.slice(0, 8)}… ≠ .env issuer ${issuerPublic.slice(0, 8)}…`);
    }
  } catch {
    warn("No PI_MCB_ISSUER_SECRET — skipping on-chain checks");
    console.log("");
    console.log("Next: set .env secrets, then re-run launchpad-align");
    process.exit(fails.length ? 1 : 0);
  }

  const cfg = netConfig();
  const server = new StellarSDK.Horizon.Server(cfg.horizon);
  const code = env("PI_MCB_TOKEN_CODE", true) || "McB";
  const { issuerKp, distributorKp } = loadIssuerDistributorPair();
  const issuer = issuerKp.publicKey();
  const homeDomain = env("PI_MCB_HOME_DOMAIN", true) || "mcbuleli.com";
  const nativeLabel = cfg.label.includes("Test") ? "Test-π" : "π";

  console.log("2) Issuer listing (Pi tokens.md)");
  try {
    const issAcc = await server.loadAccount(issuer);
    if (issAcc.home_domain === homeDomain) pass(`home_domain=${homeDomain}`);
    else fail(`home_domain=${issAcc.home_domain || "(empty)"} expected ${homeDomain}`);
  } catch {
    fail("issuer account not loaded on Horizon");
  }
  try {
    const assetRes = await server.assets().forCode(code).forIssuer(issuer).call();
    const rec = assetRes.records[0];
    if (!rec) fail("asset McB not on Horizon");
    else {
      const href = rec._links?.toml?.href || "";
      if (href.includes("/.well-known/pi.toml")) pass(`Horizon toml href: ${href}`);
      else fail(`Horizon toml href empty or wrong: ${href || "(empty)"}`);
      const pools = rec.num_liquidity_pools ?? 0;
      if (pools >= 1) pass(`num_liquidity_pools=${pools}`);
      else fail("no liquidity pool on asset (run create-pool)");
    }
  } catch {
    fail("Horizon assets lookup failed");
  }
  console.log("");

  console.log("3) DEX / AMM (SLICE-like depth = benchmark, not testnet requirement)");
  const { poolId } = mcbNativePoolAssets(code, issuer);
  const tomlPool =
    env("PI_MCB_LP_POOL_ID", true) ||
    tomlQuotedField(rawToml, "PI_LIQUIDITY_POOL_TESTNET") ||
    tomlQuotedField(rawToml, "PI_LIQUIDITY_POOL_MAINNET");
  if (tomlPool && tomlPool !== poolId) fail("pi.toml pool id ≠ canonical McB/native pool id");
  else pass(`canonical pool ${poolId.slice(0, 16)}…`);

  let nativeInPool = 0;
  let mcbInPool = 0;
  let distLpShares = 0;
  try {
    const pool = await server.liquidityPools().liquidityPoolId(poolId).call();
    for (const r of pool.reserves) {
      if (r.asset === "native") nativeInPool = Number(r.amount);
      else if (String(r.asset).startsWith(`${code}:`)) mcbInPool = Number(r.amount);
    }
    const distAcc = await server.loadAccount(distributorKp.publicKey());
    for (const b of distAcc.balances) {
      if (b.asset_type === "liquidity_pool_shares" && b.liquidity_pool_id === poolId) {
        distLpShares = Number(b.balance);
      }
    }
  } catch {
    fail("could not load liquidity pool from Horizon");
  }

  if (nativeInPool > 0 && mcbInPool > 0) {
    const price = nativeInPool / mcbInPool;
    pass(
      `pool reserves ${nativeInPool.toFixed(2)} ${nativeLabel} + ${mcbInPool.toFixed(2)} McB (~${price.toFixed(4)} ${nativeLabel}/McB)`,
    );
  } else fail("pool reserves empty on Horizon");

  if (distLpShares > 0) {
    pass(`distributor LP shares ${distLpShares} (Pi Wallet « Pool » may show YOUR liquidity on distributor wallet)`);
  } else {
    warn(
      "distributor has 0 LP shares — fiche McB peut afficher 0/0 réserves ; run add-liquidity from distributor or view Tokens → More Liquidity Pools",
    );
  }

  if (nativeInPool < minNative) {
    warn(
      `Test-π in pool ${nativeInPool.toFixed(0)} < PI_MCB_LP_ALIGN_MIN_NATIVE=${minNative} — shallow AMM (volatile price vs SLICE)`,
    );
  } else pass(`depth ≥ min native (${minNative})`);

  if (nativeInPool < targetNative) {
    const add = (targetNative - nativeInPool).toFixed(0);
    warn(
      `Below SLICE-style testnet target ~${targetNative} ${nativeLabel} in pool (SLICE ref ~${(sliceBenchmarkNative / 1e6).toFixed(1)}M). ` +
        `Approx. add: PI_MCB_LP_ADD_NATIVE=${add} then npm run pi-mcb-token -- add-liquidity (repeat; needs McB + ${nativeLabel} on distributor)`,
    );
  } else pass(`depth ≥ target native (${targetNative}) — closer to Launchpad reference UX`);

  console.log("");
  console.log("4) Launchpad product (mainnet Q1 2027 — not automatic on testnet)");
  console.log("  · Ecosystem Launchpad listing = Pi portal + app mainnet validated (not only pi.toml)");
  console.log("  · TGE: bucket B 100M McB + π seed LP — docs/mcb-pi-mainnet-supply.md");
  console.log("  · McB in-app utility (M1) stays separate from on-chain float — docs/mcb-pi-vision.md");
  if (net === "testnet") {
    pass("testnet path: metadata + AMM proven; pursue Launchpad dossier when Pi opens mainnet ecosystem slot");
  }

  console.log("");
  if (fails.length) {
    console.log(`Result: ${fails.length} FAIL, ${warns.length} WARN`);
    process.exit(1);
  }
  console.log(`Result: aligned on-chain metadata/DEX${warns.length ? ` (${warns.length} WARN — mostly LP depth / UI)` : ""}`);
}

async function cmdSetHomeDomain() {
  const cfg = netConfig();
  const server = new StellarSDK.Horizon.Server(cfg.horizon);
  const homeDomain = env("PI_MCB_HOME_DOMAIN", true) || "mcbuleli.com";
  const issuerKp = StellarSDK.Keypair.fromSecret(issuerSecret());
  const base = await baseFee(server);
  const issuerAccount = await server.loadAccount(issuerKp.publicKey());

  const tx = new StellarSDK.TransactionBuilder(issuerAccount, {
    fee: base,
    networkPassphrase: cfg.passphrase,
    timebounds: await server.fetchTimebounds(90),
  })
    .addOperation(StellarSDK.Operation.setOptions({ homeDomain }))
    .build();
  tx.sign(issuerKp);
  await server.submitTransaction(tx);
  console.log(`home_domain set to ${homeDomain}`);
  console.log(`Host pi.toml at https://${homeDomain}/.well-known/pi.toml (text/plain, HTTPS).`);
}

function cmdPrintToml() {
  const code = env("PI_MCB_TOKEN_CODE", true) || "McB";
  const issuer = StellarSDK.Keypair.fromSecret(issuerSecret()).publicKey();
  const name = env("PI_MCB_TOKEN_NAME", true) || "McBuleli";
  const desc =
    env("PI_MCB_TOKEN_DESC", true) ||
    "Jeton utilitaire McBuleli sur Pi Network — récompenses et utilité ecosystem (pas un titre financier).";
  const image =
    env("PI_MCB_TOKEN_IMAGE", true) || "https://mcbuleli.com/brand/logo-mark-256.png";
  const orgUrl = env("PI_MCB_ORG_URL", true) || "https://mcbuleli.com";
  const orgDesc =
    env("PI_MCB_ORG_DESC", true) ||
    "McBuleli — jeton utilitaire ecosystem sur Pi Network (π = paiements app, McB = récompenses et utilité).";
  const fixedSupply = env("PI_MCB_FIXED_SUPPLY", true) || env("PI_MCB_MINT_AMOUNT", true) || "1000000";
  const net = env("PI_MCB_NETWORK", true) || "testnet";
  const status = net === "testnet" ? "test" : "live";
  const orgEmail = env("PI_MCB_ORG_EMAIL", true) || "hi@mcbuleli.org";
  const poolId = env("PI_MCB_LP_POOL_ID", true);
  let poolLine = "";
  if (poolId) {
    if (net === "testnet") {
      poolLine = `PI_LIQUIDITY_POOL_TESTNET="${poolId}"\n\n`;
    } else {
      poolLine = `PI_LIQUIDITY_POOL_MAINNET="${poolId}"\n\n`;
    }
  }

  const toml = `VERSION="1.0"

ORG_NAME="${name.replace(/"/g, '\\"')}"
ORG_URL="${orgUrl}"
ORG_LOGO="${image}"
ORG_DESCRIPTION="${orgDesc.replace(/"/g, '\\"')}"
ORG_OFFICIAL_EMAIL="${orgEmail}"

${poolLine}[[CURRENCIES]]
code="${code}"
issuer="${issuer}"
name="${name.replace(/"/g, '\\"')}"
desc="${desc.replace(/"/g, '\\"')}"
image="${image}"
display_decimals=2
fixed_number=${fixedSupply}
is_unlimited=false
is_asset_anchored=false
status=${status}
`;
  console.log(toml);
  console.error("\nCopy to content/pi-token/pi.toml then deploy via VPS after mint + home domain.");
}

const cmd = process.argv[2] || "help";
const commands = {
  status: cmdStatus,
  market: cmdMarket,
  "create-pool": cmdCreatePool,
  "add-liquidity": cmdAddLiquidity,
  "pool-audit": cmdPoolAudit,
  "launchpad-align": cmdLaunchpadAlign,
  mint: cmdMint,
  "mint-split": cmdMintSplit,
  "freeze-issuer": cmdFreezeIssuer,
  "set-home-domain": cmdSetHomeDomain,
  "print-toml": cmdPrintToml,
  help: async () => {
    console.log(`Usage: node --env-file=.env scripts/pi-mcb-token.mjs <command> [--dry-run]

Commands:
  status            Issuer / distributor balances, asset toml link
  market            Supply, LP, carnet, cap. indicatif vs Pi Wallet UI
  create-pool       Depôt initial McB + Test-π LP (distributor, CLI)
  add-liquidity     Ajout proportionnel au pool (PI_MCB_LP_ADD_NATIVE)
  pool-audit        Horizon pool vs affichage Pi Wallet (global vs ta part LP)
  launchpad-align   Checklist Pi listing + DEX/AMM vs Launchpad (docs/mcb-pi-launchpad-dex-alignment.md)
  mint              changeTrust + payment (first mint)
  mint-split        Distributor → bucket wallets (mainnet-split.json or PI_MCB_SPLIT_*_G)
  freeze-issuer     Issuer masterWeight=0 (PI_MCB_ISSUER_FREEZE_CONFIRM=yes)
  set-home-domain   setOptions homeDomain on issuer
  print-toml        stdout for https://<domain>/.well-known/pi.toml

Mainnet order: mint → mint-split --dry-run → mint-split → set-home-domain → deploy pi.toml → create-pool → freeze-issuer

npm run pi-mcb-token -- status
`);
  },
};

const fn = commands[cmd];
if (!fn) {
  console.error(`Unknown command: ${cmd}`);
  process.exit(1);
}
Promise.resolve(fn()).catch((err) => {
  console.error(err?.response?.data?.extras ?? err?.message ?? err);
  process.exit(1);
});