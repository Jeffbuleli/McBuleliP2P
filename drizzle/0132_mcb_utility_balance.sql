-- McB utility balance (Pi ecosystem) + one-shot BP migration marker

ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "mcb_utility_balance" numeric(24, 7) NOT NULL DEFAULT 0;

ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "bp_to_mcb_migrated_at" timestamp with time zone;

CREATE INDEX IF NOT EXISTS "users_bp_to_mcb_migrated_at_idx"
  ON "users" ("bp_to_mcb_migrated_at");

COMMENT ON COLUMN "users"."mcb_utility_balance" IS 'In-app McB utility (Pi); earn/spend ledger; withdraw to Pi wallet later';
COMMENT ON COLUMN "users"."bp_to_mcb_migrated_at" IS 'Set when legacy BP balance was converted to mcb_utility_balance (100 BP = 1 McB floor)';
