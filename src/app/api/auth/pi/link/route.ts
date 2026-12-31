import { NextResponse } from "next/server";
import { piMeFromAccessToken } from "@/lib/pi-access-token-server";
import { syncPiUidToSessionUser } from "@/lib/pi-sync-user-from-pi-me";
import { getSessionUserId } from "@/lib/session";

export async function POST(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await req.json().catch(() => null)) as
    | { accessToken?: string }
    | null;
  const accessToken = body?.accessToken?.trim() ?? "";
  if (!accessToken) {
    return NextResponse.json({ error: "Missing accessToken." }, { status: 400 });
  }

  const me = await piMeFromAccessToken(accessToken);
  if (!me) {
    return NextResponse.json({ error: "Invalid Pi access token." }, { status: 401 });
  }

  const synced = await syncPiUidToSessionUser(userId, me);
  if (!synced.ok) {
    return NextResponse.json({ error: "pi_uid_already_linked" }, { status: 409 });
  }

  return NextResponse.json({ ok: true, pi: { uid: me.uid, username: me.username } });
}

