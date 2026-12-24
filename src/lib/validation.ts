import { z } from "zod";
import { normalizeAuthEmail } from "@/lib/auth/email-normalize";
import { STAFF_SCOPES } from "@/lib/staff-scopes";
import type { CexId } from "./networks";

const email = z
  .string()
  .trim()
  .min(3)
  .max(255)
  .email()
  .transform((v) => normalizeAuthEmail(v));

export const loginSchema = z.object({
  email: email,
  password: z.string().min(8).max(128),
  turnstileToken: z.string().trim().min(1).optional(),
});

export const registerSchema = loginSchema.extend({
  displayName: z
    .string()
    .trim()
    .min(2, "Pseudo too short")
    .max(30, "Pseudo too long")
    .regex(/^[\p{L}\p{N}._ -]+$/u, "Invalid characters in pseudo"),
  /** ISO 3166-1 alpha-2, or OTHER if the user is outside the quick list. */
  countryCode: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .refine((v) => v === "OTHER" || /^[A-Z]{2}$/.test(v), "Invalid country code")
    .optional(),
  referralCode: z.string().trim().min(4).max(16).optional(),
  /** Safe in-app path to resume after email verify (e.g. /hackathon#register). */
  returnPath: z.string().trim().max(500).optional(),
});

const networkEnum = z.enum(["TRC20", "ERC20", "BEP20"]);

const cexUsdt: z.ZodType<CexId> = z.enum(["binance", "okx"]);

const depositUsdtIntent = z.object({
  /** Hint - server may override from USDT_WALLET_PROVIDER. */
  provider: cexUsdt,
  asset: z.literal("USDT"),
  network: networkEnum,
  /** Planned gross USDT deposit (validated against corridor minimums server-side). */
  declaredAmountUsdt: z.string().regex(/^\d+(\.\d+)?$/),
  /** Optional reference / memo for the user’s own records (not the exchange destination tag). */
  userNote: z.string().trim().max(512).optional(),
});

const depositPiIntent = z.object({
  provider: z.literal("manual"),
  asset: z.literal("PI"),
  network: z.literal("PI_MAIN"),
  declaredAmountPi: z.string().regex(/^\d+(\.\d+)?$/),
  userNote: z.string().trim().max(512).optional(),
});

/** USDT via Binance or OKX address; Pi via super-admin receive address (manual review). */
export const depositIntentSchema = z.discriminatedUnion("asset", [
  depositUsdtIntent,
  depositPiIntent,
]);

export const depositConfirmSchema = z.object({
  txid: z.string().trim().min(8).max(512),
});

export const withdrawalSchema = z.discriminatedUnion("asset", [
  z.object({
    asset: z.literal("USDT"),
    network: networkEnum,
    address: z.string().trim().min(10).max(256),
    memo: z.string().trim().max(256).optional(),
    /** Net USDT to destination; platform fee is added on top (see `/api/config/withdraw-fees`). */
    amount: z.string().regex(/^\d+(\.\d+)?$/),
  }),
  z.object({
    asset: z.literal("PI"),
    network: z.literal("PI_MAIN"),
    address: z.string().trim().min(20).max(128),
    memo: z.string().trim().max(256).optional(),
    amount: z.string().regex(/^\d+(\.\d+)?$/),
  }),
]);

export const adminCompleteWithdrawalSchema = z.object({
  txid: z.string().trim().min(8).max(512),
  agentNote: z.string().trim().max(2000).optional(),
});

export const adminRejectWithdrawalSchema = z.object({
  reason: z.string().trim().min(3).max(1000),
});

export const adminApproveDepositSchema = z.object({
  amount: z.string().regex(/^\d+(\.\d+)?$/),
  agentNote: z.string().trim().max(2000).optional(),
});

export const adminRejectDepositSchema = z.object({
  reason: z.string().trim().min(3).max(1000),
});

const staffScopeZ = z.enum(STAFF_SCOPES);

export const adminSetRoleSchema = z
  .object({
    role: z.enum(["user", "agent", "super_admin"]),
    /** When `role` is `agent`, optional explicit module list. Omit to leave unchanged. */
    staffScopes: z.array(staffScopeZ).nullable().optional(),
  })
  .strict();

export const assistantChatSchema = z.object({
  conversationId: z.string().uuid().optional().nullable(),
  message: z.string().trim().min(1).max(4000),
  guestToken: z.string().trim().min(16).max(64).optional().nullable(),
  locale: z.enum(["en", "fr", "sw"]).optional(),
  pageContext: z.string().trim().max(128).optional().nullable(),
  stream: z.boolean().optional(),
});

export const assistantKnowledgeSchema = z.object({
  slug: z.string().trim().min(2).max(128),
  category: z.string().trim().min(2).max(64),
  locale: z.enum(["all", "en", "fr", "sw"]).default("all"),
  title: z.string().trim().min(2).max(256),
  content: z.string().trim().min(10).max(20000),
  tags: z.array(z.string().trim().max(64)).max(20).optional(),
  priority: z.number().int().min(0).max(1000).optional(),
  published: z.boolean().optional(),
});
