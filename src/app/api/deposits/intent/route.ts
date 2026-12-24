import { NextResponse } from "next/server";
import { and, eq, sql } from "drizzle-orm";
import { getDb, deposits } from "@/db";
import { getSessionUserId } from "@/lib/session";
import { depositIntentSchema } from "@/lib/validation";
import { USDT_NETWORKS, okxChainForUsdtNetwork } from "@/lib/networks";
import { binanceDepositAddress } from "@/lib/binance";
import { okxUsdtDepositAddress } from "@/lib/okx";
import { binanceWalletErrorPayload } from "@/lib/binance-wallet-error-response";
import { DepositStatus } from "@/lib/status";
import {
  MIN_DEPOSIT_USDT_FIRST,
  MIN_DEPOSIT_USDT_SUBSEQUENT,
} from "@/lib/usdt-deposit-constants";
import { fmtWalletAmount } from "@/lib/wallet-types";
import { PI_MAIN_NETWORK_ID } from "@/lib/pi-constants";
import { getPiReceiveAddressForDeposits } from "@/lib/pi-receive-address";
import { notifyStaffWithdrawalsScope } from "@/lib/staff-notifications";
import { createDepositSession } from "@/lib/wallet-deposit-sessions";
import { walletDepositAutoEnabled } from "@/lib/usdt-wallet-features";
import {
  isUsdtNetworkAllowed,
  resolveUsdtWalletProvider,
} from "@/lib/usdt-wallet-provider";
import { scheduleEmailTask } from "@/lib/email/schedule-email";
import { resolveEmailLocale } from "@/lib/email/locale";
import { notifyDepositIntentEmail } from "@/lib/email/wallet-crypto-notify";

function scheduleDepositIntentEmail(args: {
  req: Request;
  userId: string;
  depositId: string;
  asset: string;
  amount: string;
  networkCanonical: string;
  depositAddress: string;
}) {
  scheduleEmailTask(async () => {
    const locale = await resolveEmailLocale(args.req);
    await notifyDepositIntentEmail({
      userId: args.userId,
      depositId: args.depositId,
      asset: args.asset,
      amount: args.amount,
      networkCanonical: args.networkCanonical,
      depositAddress: args.depositAddress,
      locale,
    });
  });
}

export async function POST(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const parsed = depositIntentSchema.safeParse(await req.json());
  if (!parsed.success) {
    const flat = parsed.error.flatten();
    const first =
      Object.values(flat.fieldErrors).flat()[0] ?? "Invalid deposit request.";
    return NextResponse.json(
      { message: first, fieldErrors: flat.fieldErrors },
      { status: 400 },
    );
  }
  const body = parsed.data;
  const db = getDb();

  if (body.asset === "PI") {
    const addressShown = await getPiReceiveAddressForDeposits();
    if (!addressShown) {
      return NextResponse.json(
        {
          message:
            "Pi deposits require a receiving address (super-admin → Pi settings).",
        },
        { status: 503 },
      );
    }
    const declaredNum = Number(body.declaredAmountPi);
    if (!Number.isFinite(declaredNum) || declaredNum <= 0) {
      return NextResponse.json(
        { message: "deposit_invalid_declared_amount" },
        { status: 400 },
      );
    }
    const minPi = Number(process.env.MIN_DEPOSIT_PI ?? "1");
    if (declaredNum + 1e-12 < minPi) {
      return NextResponse.json(
        { message: "deposit_declared_below_min", min: String(minPi) },
        { status: 400 },
      );
    }
    const [row] = await db
      .insert(deposits)
      .values({
        userId,
        provider: "manual",
        asset: "PI",
        networkCanonical: PI_MAIN_NETWORK_ID,
        networkCex: "manual",
        addressShown,
        memoShown: null,
        declaredAmountUsdt: fmtWalletAmount(declaredNum),
        userNote: body.userNote ?? null,
        minConfirmations: 1,
        status: DepositStatus.AWAITING_TRANSFER,
      })
      .returning();
    await notifyStaffWithdrawalsScope({
      kind: "admin_deposit_order",
      payload: { depositId: row.id, asset: row.asset },
    });
    scheduleDepositIntentEmail({
      req,
      userId,
      depositId: row.id,
      asset: row.asset,
      amount: fmtWalletAmount(declaredNum),
      networkCanonical: row.networkCanonical,
      depositAddress: row.addressShown,
    });
    return NextResponse.json({ deposit: row });
  }

  if (!resolveUsdtWalletProvider()) {
    return NextResponse.json(
      { message: "deposit_binance_not_configured" },
      { status: 503 },
    );
  }
  const usdtProvider = resolveUsdtWalletProvider()!;
  if (!isUsdtNetworkAllowed(usdtProvider, body.network)) {
    return NextResponse.json(
      { message: "deposit_network_unsupported_provider" },
      { status: 400 },
    );
  }
  const declaredNum = Number(body.declaredAmountUsdt);
  if (!Number.isFinite(declaredNum) || declaredNum <= 0) {
    return NextResponse.json(
      { message: "deposit_invalid_declared_amount" },
      { status: 400 },
    );
  }

  const [{ c }] = await db
    .select({ c: sql<number>`count(*)::int` })
    .from(deposits)
    .where(
      and(
        eq(deposits.userId, userId),
        eq(deposits.asset, "USDT"),
        eq(deposits.status, DepositStatus.CONFIRMED),
      ),
    );
  const prevConfirmed = Number(c ?? 0);
  const minGross =
    prevConfirmed > 0 ? MIN_DEPOSIT_USDT_SUBSEQUENT : MIN_DEPOSIT_USDT_FIRST;
  if (declaredNum + 1e-12 < minGross) {
    return NextResponse.json(
      {
        message: "deposit_declared_below_min",
        min: String(minGross),
      },
      { status: 400 },
    );
  }

  const spec = USDT_NETWORKS[body.network];
  let address: string;
  let memo: string | null;
  let networkCex: string;
  try {
    if (usdtProvider === "okx") {
      const r = await okxUsdtDepositAddress(body.network);
      address = r.address;
      memo = r.tag;
      networkCex = okxChainForUsdtNetwork(body.network);
    } else {
      const r = await binanceDepositAddress({
        coin: body.asset,
        network: body.network,
      });
      address = r.address;
      memo = r.tag?.trim() ? r.tag.trim() : null;
      networkCex = spec.binanceNetwork;
    }
  } catch (e) {
    if (usdtProvider === "binance") {
      const errBody = await binanceWalletErrorPayload(e, userId);
      return NextResponse.json(errBody, { status: 503 });
    }
    const raw = e instanceof Error ? e.message : String(e);
    const { isSuperAdminUserId } = await import("@/lib/bot-super-admin");
    const isSuper = await isSuperAdminUserId(userId);
    return NextResponse.json(
      {
        message: "deposit_provider_unavailable",
        ...(isSuper && raw.trim()
          ? { adminDetail: raw.trim().slice(0, 800) }
          : {}),
      },
      { status: 503 },
    );
  }

  const declaredStr = fmtWalletAmount(declaredNum);
  const noteTrim = body.userNote?.trim();

  const [row] = await db
    .insert(deposits)
    .values({
      userId,
      provider: usdtProvider,
      asset: body.asset,
      networkCanonical: body.network,
      networkCex,
      addressShown: address,
      memoShown: memo,
      minConfirmations: spec.defaultConfirmations,
      status: DepositStatus.AWAITING_TRANSFER,
      declaredAmountUsdt: declaredStr,
      userNote: noteTrim ? noteTrim : null,
    })
    .returning();

  const declared = Number(declaredStr);
  let session:
    | {
        id: string;
        expiresAt: string;
        graceUntil: string;
        expectedAmount: string;
      }
    | null = null;
  if (walletDepositAutoEnabled() && row.asset === "USDT") {
    try {
      session = await createDepositSession({
        userId,
        depositId: row.id,
        networkCanonical: row.networkCanonical,
        sharedAddress: row.addressShown,
        memoShown: row.memoShown,
        declaredAmount: declared,
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : "";
      if (msg === "deposit_amount_slot_exhausted") {
        return NextResponse.json(
          { message: "deposit_amount_slot_exhausted" },
          { status: 503 },
        );
      }
      throw e;
    }
  }

  await notifyStaffWithdrawalsScope({
    kind: "admin_deposit_order",
    payload: { depositId: row.id, asset: row.asset },
  });

  scheduleDepositIntentEmail({
    req,
    userId,
    depositId: row.id,
    asset: row.asset,
    amount: declaredStr,
    networkCanonical: row.networkCanonical,
    depositAddress: row.addressShown,
  });

  return NextResponse.json({ deposit: row, session });
}
