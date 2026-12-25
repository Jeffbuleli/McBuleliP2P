#!/usr/bin/env node
/** One-off: set PI_MCB_DISTRIBUTOR_SECRET_MAINNET from PI_MCB_ISSUER_SECRET if missing */
import { readFileSync, writeFileSync } from "fs";

const p = new URL("../.env", import.meta.url).pathname;
let t = readFileSync(p, "utf8");
if (/^PI_MCB_DISTRIBUTOR_SECRET_MAINNET=/m.test(t)) {
  console.log("PI_MCB_DISTRIBUTOR_SECRET_MAINNET already set");
  process.exit(0);
}
let dist = "";
for (const l of t.split("\n")) {
  const key = l.split("=")[0]?.trim();
  if (key === "PI_MCB_ISSUER_SECRET") {
    dist = l.split("=")[1].split("#")[0].trim();
    break;
  }
}
if (!dist) {
  console.error("No PI_MCB_ISSUER_SECRET found");
  process.exit(1);
}
t = t.replace(
  /^(PI_MCB_ISSUER_SECRET_MAINNET=.*)$/m,
  `$1\nPI_MCB_DISTRIBUTOR_SECRET_MAINNET=${dist}  # treasury mainnet (ex testnet issuer key line)`,
);
writeFileSync(p, t);
console.log("PI_MCB_DISTRIBUTOR_SECRET_MAINNET added");