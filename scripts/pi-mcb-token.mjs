#!/usr/bin/env node
/**
 * McB on Pi (Stellar asset) — trustline, mint, home domain.
 * @see docs/mcb-pi-token-setup.md
 * @see https://github.com/pi-apps/pi-platform-docs/blob/master/tokens.md
 *
 * Secrets: PI_MCB_ISSUER_SECRET, PI_MCB_DISTRIBUTOR_SECRET in .env (never commit).
 */
import StellarSDK from "@stellar/stellar-sdk";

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

function loadIssuerDistributorPair() {
  const issuerKp = StellarSDK.Keypair.fromSecret(env("PI_MCB_ISSUER_SECRET"));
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

async function cmdMint() {
  const cfg = netConfig();
  const server = new StellarSDK.Horizon.Server(cfg.horizon);
  const code = env("PI_MCB_TOKEN_CODE", true) || "McB";
  const amount = env("PI_MCB_MINT_AMOUNT", true) || "1000000";
  const { issuerKp, distributorKp } = loadIssuerDistributorPair();
  const asset = assetFromIssuer(code, issuerKp.publicKey());
  const base = await baseFee(server);

  const distributorAccount = await server.loadAccount(distributorKp.publicKey());
  const trustTx = new StellarSDK.TransactionBuilder(distributorAccount, {
    fee: base,
    networkPassphrase: cfg.passphrase,
    timebounds: await server.fetchTimebounds(90),
  })
    .addOperation(StellarSDK.Operation.changeTrust({ asset, limit: undefined }))
    .build();
  trustTx.sign(distributorKp);
  await server.submitTransaction(trustTx);
  console.log("Trustline established — token registered on-chain.");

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

async function cmdSetHomeDomain() {
  const cfg = netConfig();
  const server = new StellarSDK.Horizon.Server(cfg.horizon);
  const homeDomain = env("PI_MCB_HOME_DOMAIN", true) || "mcbuleli.com";
  const issuerKp = StellarSDK.Keypair.fromSecret(env("PI_MCB_ISSUER_SECRET"));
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
  const issuerSk = env("PI_MCB_ISSUER_SECRET");
  const issuer = StellarSDK.Keypair.fromSecret(issuerSk).publicKey();
  const name = env("PI_MCB_TOKEN_NAME", true) || "McBuleli";
  const desc =
    env("PI_MCB_TOKEN_DESC", true) ||
    "Jeton utilitaire McBuleli sur Pi Network — récompenses et utilité ecosystem (pas un titre financier).";
  const image =
    env("PI_MCB_TOKEN_IMAGE", true) || "https://mcbuleli.com/brand/logo-mark-256.png";

  const toml = `[[CURRENCIES]]
code="${code}"
issuer="${issuer}"
name="${name}"
desc="${desc.replace(/"/g, '\\"')}"
image="${image}"
`;
  console.log(toml);
  console.error("\nCopy to public/.well-known/pi.toml or deploy via VPS after mint + home domain.");
}

const cmd = process.argv[2] || "help";
const commands = {
  status: cmdStatus,
  mint: cmdMint,
  "set-home-domain": cmdSetHomeDomain,
  "print-toml": cmdPrintToml,
  help: async () => {
    console.log(`Usage: node --env-file=.env scripts/pi-mcb-token.mjs <command>

Commands:
  status            Issuer / distributor balances, asset toml link
  mint              changeTrust + payment (first mint)
  set-home-domain   setOptions homeDomain on issuer
  print-toml        stdout for https://<domain>/.well-known/pi.toml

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