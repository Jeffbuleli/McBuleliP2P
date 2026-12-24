/**
 * Quick check that OKX_API_* credentials work (wallet rails).
 * Run: npm run verify:okx
 */
import crypto from "node:crypto";

const base = (process.env.OKX_API_BASE ?? "https://www.okx.com").replace(/\/$/, "");
const key = process.env.OKX_API_KEY?.trim();
const secret = process.env.OKX_API_SECRET?.trim();
const passphrase = process.env.OKX_API_PASSPHRASE?.trim();

if (!key || !secret || !passphrase) {
  console.error(
    "Set OKX_API_KEY, OKX_API_SECRET, and OKX_API_PASSPHRASE (e.g. in .env).",
  );
  process.exit(1);
}

function sign(ts, method, path, body) {
  const prehash = ts + method.toUpperCase() + path + body;
  return crypto.createHmac("sha256", secret).update(prehash).digest("base64");
}

async function okxGet(pathWithQuery) {
  const ts = new Date().toISOString();
  const sig = sign(ts, "GET", pathWithQuery, "");
  const res = await fetch(`${base}${pathWithQuery}`, {
    headers: {
      "OK-ACCESS-KEY": key,
      "OK-ACCESS-SIGN": sig,
      "OK-ACCESS-TIMESTAMP": ts,
      "OK-ACCESS-PASSPHRASE": passphrase,
    },
  });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    console.error("Non-JSON:", res.status, text.slice(0, 400));
    process.exit(1);
  }
  if (!res.ok || json.code !== "0") {
    console.error("OKX error:", res.status, json.msg ?? text.slice(0, 300), "code", json.code);
    process.exit(1);
  }
  return json.data;
}

console.log("API host:", base);
console.log("Key prefix:", `${key.slice(0, 8)}…`);

try {
  const ipRes = await fetch("https://api.ipify.org?format=json", {
    signal: AbortSignal.timeout(8000),
  });
  const ipJson = await ipRes.json();
  if (ipJson?.ip) {
    console.log("Public IP (whitelist on OKX if IP binding is enabled):", ipJson.ip);
  }
} catch {
  /* ignore */
}

const balance = await okxGet("/api/v5/account/balance");
const details = balance?.[0]?.details ?? [];
const nonZero = details.filter((d) => Number(d.availBal ?? 0) > 0 || Number(d.frozenBal ?? 0) > 0);
console.log("OK - OKX trading account balance readable.");
console.log(
  "Non-zero assets (sample):",
  nonZero.slice(0, 6).map((d) => `${d.ccy}:${d.availBal}`),
);

const chain = process.env.OKX_USDT_TRC20_CHAIN?.trim() || "USDT-TRC20";
const q = new URLSearchParams({ ccy: "USDT", chain });
const addrRows = await okxGet(`/api/v5/asset/deposit-address?${q}`);
if (!addrRows?.[0]?.addr) {
  console.error("No USDT deposit address returned for chain", chain);
  process.exit(1);
}
console.log(`OK - USDT deposit address (${chain}):`, `${addrRows[0].addr.slice(0, 12)}…`);