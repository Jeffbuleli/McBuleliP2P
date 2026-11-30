import { NextResponse } from "next/server";
import { z } from "zod";
import { resetPassword } from "@/lib/citizen/accounts";

const bodySchema = z.object({
  token: z.string().trim().min(20).max(200),
  password: z.string().min(8).max(80),
});

export async function POST(req: Request) {
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }
  const ok = resetPassword(parsed.data.token, parsed.data.password);
  if (!ok) {
    return NextResponse.json({ error: "invalid_token" }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
