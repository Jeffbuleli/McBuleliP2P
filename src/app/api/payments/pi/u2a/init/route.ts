import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUserId } from "@/lib/session";
import {
  PI_U2A_ACTIONS,
  assertPiMainnetDonateAllowed,
  mergePiU2APaymentMeta,
  upsertPiU2APaymentRecord,
} from "@/lib/pi-u2a-server-record";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const bodyZ = z.object({
  paymentId: z.string().min(8),
  action: z.enum(PI_U2A_ACTIONS),
  actionRefId: z.string().uuid().optional(),
  amount: z.string().min(1),
  memo: z.string().min(1),
  meta: z.record(z.string(), z.unknown()).optional(),
  /** Matches Pi SDK `sandbox` / `resolvePiSdkSandbox()` - selects server API key + ledger asset. */
  sandbox: z.boolean().optional(),
});

export async function POST(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const json = await req.json().catch(() => null);
  const parsed = bodyZ.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ message: "Invalid body." }, { status: 400 });
  }

  const { paymentId, action, actionRefId, amount, memo, meta, sandbox } =
    parsed.data;

  try {
    assertPiMainnetDonateAllowed(action, sandbox);
    await upsertPiU2APaymentRecord({
      userId,
      paymentId,
      action,
      amount,
      memo,
      actionRefId,
      meta: mergePiU2APaymentMeta(meta, sandbox),
    });
  } catch (e) {
    const code = e instanceof Error ? e.message : "";
    if (code === "mainnet_donate_sandbox_conflict") {
      return NextResponse.json(
        { message: "Mainnet donate must use production Pi SDK." },
        { status: 400 },
      );
    }
    if (code === "mainnet_donate_disabled") {
      return NextResponse.json({ message: "Not available." }, { status: 404 });
    }
    if (code === "missing_action_ref" || code === "ad_not_found") {
      return NextResponse.json({ message: "Not found." }, { status: 404 });
    }
    throw e;
  }

  return NextResponse.json({ ok: true });
}

