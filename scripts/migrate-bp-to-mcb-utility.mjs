#!/usr/bin/env node
/**
 * One-shot BP → McB utility migration (100 BP = 1 McB, floor).
 *
 *   npm run db:migrate-bp-to-mcb -- --dry-run
 *   npm run db:migrate-bp-to-mcb -- --apply
 *
 * Requires drizzle/0132 applied. Loads .env then .env.render if present.
 */
import fs from "node:fs";
import path from "node:path";

function loadEnvFile(rel) {
  const abs = path.join(process.cwd(), rel);
  if (!fs.existsSync(abs)) return;
  for (const line of fs.readFileSync(abs, "utf8").split("\n")) {
    const m = line.match(/^([^#=]+)=(.*)$/);
    if (m) process.env[m[1].trim()] = m[2].trim().replace(/^["']|["']$/g, "");
  }
}

const presetDatabaseUrl = process.env.DATABASE_URL?.trim();
if (!presetDatabaseUrl) {
  loadEnvFile(".env");
  loadEnvFile("ops/vps/.env");
  loadEnvFile(".env.render");
}

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL missing — set in .env or .env.render");
  process.exit(1);
}

const apply = process.argv.includes("--apply");
const dryRun = !apply || process.argv.includes("--dry-run");

const {
  previewBpToMcbMigration,
  applyBpToMcbMigration,
} = await import("../src/lib/mcb-bp-migration-service.ts");

if (dryRun && !apply) {
  console.log("BP → McB migration (dry-run)\n");
  const preview = await previewBpToMcbMigration();
  console.log(JSON.stringify({ ...preview, rows: preview.rows.slice(0, 20) }, null, 2));
  if (preview.rows.length > 20) {
    console.log(`… ${preview.rows.length - 20} more rows omitted`);
  }
  if (preview.abortedOverCap) {
    console.error(
      `\nABORT: total McB ${preview.totalMcbCredited} exceeds MCB_BP_MIGRATION_MAX_TOTAL_MCB=${preview.maxTotalMcbEnv}`,
    );
    process.exit(2);
  }
  console.log("\nPassif McB à provisionner (issuer Pi):", preview.totalMcbCredited);
  console.log("Run with --apply after backup DB and comms users.");
  process.exit(0);
}

if (apply) {
  console.log("Applying BP → McB migration…");
  const out = await applyBpToMcbMigration();
  if ("ok" in out && out.ok === false) {
    console.error(out.code, out.preview.totalMcbCredited);
    process.exit(2);
  }
  console.log(JSON.stringify(out, null, 2));
  console.log("Done.");
}
