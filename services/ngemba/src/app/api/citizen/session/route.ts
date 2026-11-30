import { NextResponse } from "next/server";
import { z } from "zod";
import {
  ACCOUNT_COOKIE,
  accountCookieOptions,
  readAccountToken,
} from "@/lib/citizen/account-session";
import {
  accountFromSession,
  endSession,
  updateAccountProfile,
} from "@/lib/citizen/accounts";

export async function GET() {
  const token = await readAccountToken();
  const account = token ? accountFromSession(token) : null;
  if (!account) return NextResponse.json({ ok: false });
  return NextResponse.json({
    ok: true,
    email: account.email,
    firstName: account.firstName,
    phone: account.phone,
  });
}

const patchSchema = z.object({
  firstName: z.string().trim().max(80).optional(),
  phone: z.string().trim().max(24).optional(),
});

export async function PATCH(req: Request) {
  const token = await readAccountToken();
  if (!token) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const parsed = patchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }
  const account = updateAccountProfile(token, parsed.data);
  if (!account) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.json({
    ok: true,
    firstName: account.firstName,
    phone: account.phone,
  });
}

export async function DELETE() {
  const token = await readAccountToken();
  if (token) endSession(token);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(ACCOUNT_COOKIE, "", {
    ...accountCookieOptions(process.env.NODE_ENV === "production"),
    maxAge: 0,
  });
  return res;
}
