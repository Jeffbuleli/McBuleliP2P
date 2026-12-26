-- McB utility ↔ Pi testnet on-chain sync (deposits + worker state)

ALTER TABLE "mcb_utility_withdrawals"
  ADD COLUMN IF NOT EXISTS "processing_started_at" timestamp with time zone;

COMMENT ON COLUMN "mcb_utility_withdrawals"."processing_started_at" IS 'Auto-payout worker lock; stale rows revert to pending';

CREATE TABLE IF NOT EXISTS "mcb_utility_stellar_deposits" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "source_g" varchar(56) NOT NULL,
  "destination_g" varchar(56) NOT NULL,
  "amount_mcb" numeric(24, 7) NOT NULL,
  "stellar_tx_hash" varchar(64) NOT NULL,
  "network" varchar(16) NOT NULL DEFAULT 'pi_testnet',
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "mcb_utility_stellar_deposits_tx_unique"
  ON "mcb_utility_stellar_deposits" ("stellar_tx_hash");

CREATE INDEX IF NOT EXISTS "mcb_utility_stellar_deposits_user_idx"
  ON "mcb_utility_stellar_deposits" ("user_id", "created_at");

CREATE TABLE IF NOT EXISTS "mcb_utility_sync_cursors" (
  "key" varchar(48) PRIMARY KEY NOT NULL,
  "cursor" varchar(256),
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);