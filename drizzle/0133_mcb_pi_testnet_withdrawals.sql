-- M1 ledger rows + M2 Pi testnet wallet + withdrawal queue

ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "pi_wallet_testnet_g" varchar(56);

COMMENT ON COLUMN "users"."pi_wallet_testnet_g" IS 'User Pi Wallet public G… for McB testnet withdrawals';

CREATE TABLE IF NOT EXISTS "mcb_utility_grants" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "grant_type" varchar(48) NOT NULL,
  "idempotency_key" varchar(96) NOT NULL,
  "amount_mcb" numeric(24, 7) NOT NULL,
  "meta" jsonb,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "mcb_utility_grants_user_idempotency_unique"
  ON "mcb_utility_grants" ("user_id", "idempotency_key");

CREATE INDEX IF NOT EXISTS "mcb_utility_grants_user_idx"
  ON "mcb_utility_grants" ("user_id", "created_at");

CREATE TABLE IF NOT EXISTS "mcb_utility_ledger" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "amount_mcb" numeric(24, 7) NOT NULL,
  "grant_type" varchar(48),
  "note" varchar(128),
  "meta" jsonb,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "mcb_utility_ledger_user_created_idx"
  ON "mcb_utility_ledger" ("user_id", "created_at");

CREATE TABLE IF NOT EXISTS "mcb_utility_withdrawals" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "amount_mcb" numeric(24, 7) NOT NULL,
  "destination_g" varchar(56) NOT NULL,
  "network" varchar(16) NOT NULL DEFAULT 'pi_testnet',
  "status" varchar(16) NOT NULL DEFAULT 'pending',
  "tx_hash" varchar(128),
  "reject_reason" text,
  "processed_by_user_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "completed_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "mcb_utility_withdrawals_user_idx"
  ON "mcb_utility_withdrawals" ("user_id", "created_at");

CREATE INDEX IF NOT EXISTS "mcb_utility_withdrawals_status_idx"
  ON "mcb_utility_withdrawals" ("status", "created_at");